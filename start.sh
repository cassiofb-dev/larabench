#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
IMAGE_NAME="${LARABENCH_IMAGE:-larabench:resolute}"
CONTAINER_NAME="${LARABENCH_CONTAINER:-larabench-dev}"
PG_VOLUME="${LARABENCH_PG_VOLUME:-larabench-pgdata}"
NM_VOLUME="${LARABENCH_NM_VOLUME:-larabench-frontend-node_modules}"

BACKENDS=(
    "laravel-php|Laravel PHP (PHP-FPM + Nginx, Eloquent)"
    "laravel-octane-frankenphp|Laravel Octane (FrankenPHP, Eloquent)"
    "laravel-octane-swoole|Laravel Octane (Swoole, Eloquent)"
    "laravel-octane-roadrunner|Laravel Octane (RoadRunner, Eloquent)"
    "laravel-go|Laravel Go (net/http, Laravel Go DB)"
    "laravel-rust|Laravel Rust (Tokio + Axum, Laravel Rust DB)"
    "nestjs|NestJS (Node.js, TypeORM)"
    "express|Express (Node.js, Prisma)"
    "fastapi|FastAPI (Python 3.14 + Uvicorn, SQLAlchemy)"
)

BACKEND=""
SEED_ROWS=""
FRONTEND_PORT=""
WORKERS=""
RESET_DB=""
NO_PERSIST_DB=0

usage() {
    cat <<EOF
Usage: ./start.sh [options]

Starts the Larabench React frontend and a selected backend inside Docker (${IMAGE_NAME}).
If options are omitted, you will be prompted interactively.

Options:
  -b, --backend <id>     Backend ID (e.g. fastapi, laravel-go, laravel-rust, express, ...)
  -r, --rows <number>    Seed rows per table (default: 10000 interactively)
  -p, --port <port>      Frontend host/container port (default: 5173)
  -w, --workers <count>  Backend worker count (default: 4)
      --reset-db         Drop and re-migrate/re-seed the database before starting
      --ephemeral-db     Do not persist PostgreSQL data in a Docker volume
  -h, --help             Show this help message
EOF
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        -b|--backend)
            BACKEND="${2:-}"
            shift 2
            ;;
        -r|--rows)
            SEED_ROWS="${2:-}"
            shift 2
            ;;
        -p|--port)
            FRONTEND_PORT="${2:-}"
            shift 2
            ;;
        -w|--workers)
            WORKERS="${2:-}"
            shift 2
            ;;
        --reset-db)
            RESET_DB="1"
            shift
            ;;
        --ephemeral-db)
            NO_PERSIST_DB=1
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "Unknown option: $1" >&2
            usage >&2
            exit 1
            ;;
    esac
done

# Preflight checks
if ! command -v docker >/dev/null 2>&1; then
    echo "ERROR: Docker is not installed or not in PATH." >&2
    exit 1
fi

if ! docker info >/dev/null 2>&1; then
    echo "ERROR: Docker daemon is not running or you lack permission to access it." >&2
    exit 1
fi

if ! docker image inspect "${IMAGE_NAME}" >/dev/null 2>&1; then
    echo "Docker image '${IMAGE_NAME}' was not found locally."
    if [ -t 0 ]; then
        read -r -p "Build '${IMAGE_NAME}' now? [Y/n]: " BUILD_ANS
        if [[ "${BUILD_ANS}" =~ ^[Nn]$ ]]; then
            echo "Aborted. Run: docker build -t ${IMAGE_NAME} ."
            exit 1
        fi
    fi
    docker build -t "${IMAGE_NAME}" "${REPO_ROOT}"
fi

# Validate CLI backend if provided
is_valid_backend() {
    local target="$1"
    for entry in "${BACKENDS[@]}"; do
        if [ "${entry%%|*}" = "${target}" ]; then
            return 0
        fi
    done
    return 1
}

if [ -n "${BACKEND}" ] && ! is_valid_backend "${BACKEND}"; then
    echo "ERROR: Invalid backend '${BACKEND}'." >&2
    echo "Valid backends:" >&2
    for entry in "${BACKENDS[@]}"; do
        echo "  - ${entry%%|*}" >&2
    done
    exit 1
fi

# Interactive prompts
if [ -z "${BACKEND}" ]; then
    echo ""
    echo "Select a backend to run with the React frontend:"
    echo ""
    idx=1
    for entry in "${BACKENDS[@]}"; do
        id="${entry%%|*}"
        label="${entry#*|}"
        printf "  %2d) %-28s %s\n" "${idx}" "${id}" "${label}"
        idx=$((idx + 1))
    done
    echo ""
    while [ -z "${BACKEND}" ]; do
        read -r -p "Enter number [1-${#BACKENDS[@]}] (default 9 = fastapi): " CHOICE
        CHOICE="${CHOICE:-9}"
        if [[ "${CHOICE}" =~ ^[0-9]+$ ]] && [ "${CHOICE}" -ge 1 ] && [ "${CHOICE}" -le "${#BACKENDS[@]}" ]; then
            ENTRY="${BACKENDS[$((CHOICE - 1))]}"
            BACKEND="${ENTRY%%|*}"
        elif is_valid_backend "${CHOICE}"; then
            BACKEND="${CHOICE}"
        else
            echo "Invalid selection. Please enter a number from 1 to ${#BACKENDS[@]}."
        fi
    done
fi

if [ -z "${SEED_ROWS}" ]; then
    echo ""
    echo "Select seed dataset size (rows per financial table, x5 tables):"
    echo "  1) 10,000     (fast start — 50,000 total rows)"
    echo "  2) 100,000    (medium — 500,000 total rows)"
    echo "  3) 1,000,000  (full benchmark — 5,000,000 total rows)"
    read -r -p "Enter choice [1-3] or custom row count (default 1): " ROWS_CHOICE
    ROWS_CHOICE="${ROWS_CHOICE:-1}"
    case "${ROWS_CHOICE}" in
        1) SEED_ROWS=10000 ;;
        2) SEED_ROWS=100000 ;;
        3) SEED_ROWS=1000000 ;;
        *)
            if [[ "${ROWS_CHOICE}" =~ ^[0-9]+$ ]] && [ "${ROWS_CHOICE}" -gt 0 ]; then
                SEED_ROWS="${ROWS_CHOICE}"
            else
                echo "Invalid row count; using 10000."
                SEED_ROWS=10000
            fi
            ;;
    esac
fi

if [ -z "${FRONTEND_PORT}" ]; then
    read -r -p "Frontend port (default 5173): " PORT_INPUT
    FRONTEND_PORT="${PORT_INPUT:-5173}"
fi

if [ -z "${WORKERS}" ]; then
    read -r -p "Backend worker count (default 4): " WORKERS_INPUT
    WORKERS="${WORKERS_INPUT:-4}"
fi

if [ -z "${RESET_DB}" ]; then
    if [ "${NO_PERSIST_DB}" -eq 0 ] && docker volume inspect "${PG_VOLUME}" >/dev/null 2>&1; then
        read -r -p "Reset existing database volume '${PG_VOLUME}'? [y/N]: " RESET_INPUT
        if [[ "${RESET_INPUT}" =~ ^[Yy]$ ]]; then
            RESET_DB="1"
        else
            RESET_DB="0"
        fi
    else
        RESET_DB="0"
    fi
fi

# Stop any previous container with the same name
if docker ps -a --format '{{.Names}}' | grep -Fxq "${CONTAINER_NAME}"; then
    echo "Removing existing container '${CONTAINER_NAME}'..."
    docker rm -f "${CONTAINER_NAME}" >/dev/null
fi

DOCKER_ARGS=(
    run
    --rm
    -i
    --name "${CONTAINER_NAME}"
    --shm-size=1g
    -p "${FRONTEND_PORT}:${FRONTEND_PORT}"
    -e "BACKEND=${BACKEND}"
    -e "PORT=8000"
    -e "FRONTEND_PORT=${FRONTEND_PORT}"
    -e "BENCH_WORKERS=${WORKERS}"
    -e "SEED_ROWS=${SEED_ROWS}"
    -e "RESET_DB=${RESET_DB}"
    -v "${REPO_ROOT}/frontend:/larabench/frontend"
    -v "${NM_VOLUME}:/larabench/frontend/node_modules"
    -v "${REPO_ROOT}/docker/start-with-frontend.sh:/larabench/docker/start-with-frontend.sh:ro"
)

if [ -t 0 ] && [ -t 1 ]; then
    DOCKER_ARGS+=(-t)
fi

if [ "${NO_PERSIST_DB}" -eq 0 ]; then
    DOCKER_ARGS+=(-v "${PG_VOLUME}:/var/lib/postgresql")
fi

echo ""
echo "Launching container '${CONTAINER_NAME}' with backend '${BACKEND}'..."
echo "Frontend will be available at: http://localhost:${FRONTEND_PORT}"
echo ""

exec docker "${DOCKER_ARGS[@]}" "${IMAGE_NAME}" /larabench/docker/start-with-frontend.sh
