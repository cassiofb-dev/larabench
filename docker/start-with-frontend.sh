#!/usr/bin/env bash
set -euo pipefail

export PATH="/root/.laravel/bin:/root/.cargo/bin:/usr/local/go/bin:/opt/venv/bin:${PATH}"

BACKEND="${BACKEND:-fastapi}"
PORT="${PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"
BENCH_WORKERS="${BENCH_WORKERS:-4}"
SEED_ROWS="${SEED_ROWS:-10000}"
DB_NAME="${DB_NAME:-larabench}"
RESET_DB="${RESET_DB:-0}"
PG_URL_BASE="postgresql://larabench:larabench@127.0.0.1:5432"

export PORT
export APP_URL="http://127.0.0.1:${PORT}"
export DATABASE_URL="${PG_URL_BASE}/${DB_NAME}"
export SEED_ROWS
export BCRYPT_ROUNDS="${BCRYPT_ROUNDS:-10}"
export APP_KEY="base64:bGFyYWJlbmNoLWJlbmNobWFyay1rZXktMzJieXRlcyE="
export APP_ENV="production"
export APP_DEBUG="false"
export BACKEND_URL="http://127.0.0.1:${PORT}"
export FRONTEND_PORT
export BENCH_WORKERS
export LARABENCH_BACKEND_ID="${BACKEND}"

# Shared DB vars used by Laravel PHP / Octane / Node / Python frameworks
set_php_db_env() {
    export DB_CONNECTION="pgsql"
    export DB_HOST="127.0.0.1"
    export DB_PORT="5432"
    export DB_DATABASE="${DB_NAME}"
    export DB_USERNAME="larabench"
    export DB_PASSWORD="larabench"
}

FW_DIR="/larabench/frameworks/${BACKEND}"
IS_NGINX_FPM=0

case "${BACKEND}" in
    laravel-php)
        LARABENCH_BACKEND_LABEL="Laravel PHP (FPM + Nginx)"
        set_php_db_env
        IS_NGINX_FPM=1
        MIGRATE_CMD=(php artisan migrate --force)
        SEED_CMD=(php artisan db:seed --force)
        START_CMD=(nginx -c /larabench/docker/nginx-laravel-php.conf -g "daemon off;")
        ;;
    laravel-octane-frankenphp)
        LARABENCH_BACKEND_LABEL="Laravel Octane (FrankenPHP)"
        set_php_db_env
        MIGRATE_CMD=(php artisan migrate --force)
        SEED_CMD=(php artisan db:seed --force)
        START_CMD=(php artisan octane:frankenphp --host=127.0.0.1 "--port=${PORT}" "--workers=${BENCH_WORKERS}" --max-requests=1000000)
        ;;
    laravel-octane-swoole)
        LARABENCH_BACKEND_LABEL="Laravel Octane (Swoole)"
        set_php_db_env
        MIGRATE_CMD=(php artisan migrate --force)
        SEED_CMD=(php artisan db:seed --force)
        START_CMD=(php artisan octane:start --server=swoole --host=127.0.0.1 "--port=${PORT}" "--workers=${BENCH_WORKERS}" --max-requests=0)
        ;;
    laravel-octane-roadrunner)
        LARABENCH_BACKEND_LABEL="Laravel Octane (RoadRunner)"
        set_php_db_env
        MIGRATE_CMD=(php artisan migrate --force)
        SEED_CMD=(php artisan db:seed --force)
        START_CMD=(php artisan octane:start --server=roadrunner --host=127.0.0.1 "--port=${PORT}" "--workers=${BENCH_WORKERS}" --max-requests=0 --rr-config=.rr.yaml)
        ;;
    laravel-go)
        LARABENCH_BACKEND_LABEL="Laravel Go"
        unset DB_CONNECTION
        export GOMAXPROCS="${BENCH_WORKERS}"
        export APP_PORT="${PORT}"
        MIGRATE_CMD=(./bin/server migrate --force --no-interaction)
        SEED_CMD=(./bin/server db:seed --force --no-interaction)
        START_CMD=(./bin/server serve --host=127.0.0.1 "--port=${PORT}")
        ;;
    laravel-rust)
        LARABENCH_BACKEND_LABEL="Laravel Rust"
        unset DB_CONNECTION
        export TOKIO_WORKER_THREADS="${BENCH_WORKERS}"
        export APP_PORT="${PORT}"
        MIGRATE_CMD=(./target/release/laravel-rust migrate --force --no-interaction)
        SEED_CMD=(./target/release/laravel-rust db:seed --force --no-interaction)
        START_CMD=(./target/release/laravel-rust serve --host=127.0.0.1 "--port=${PORT}")
        ;;
    nestjs)
        LARABENCH_BACKEND_LABEL="NestJS (TypeORM)"
        set_php_db_env
        MIGRATE_CMD=(node dist/migrate.js)
        SEED_CMD=(node dist/seed.js)
        START_CMD=(node dist/main.js)
        ;;
    express)
        LARABENCH_BACKEND_LABEL="Express (Prisma)"
        set_php_db_env
        MIGRATE_CMD=(npx prisma migrate deploy)
        SEED_CMD=(node src/seed.js)
        START_CMD=(node src/server.js)
        ;;
    fastapi)
        LARABENCH_BACKEND_LABEL="FastAPI (SQLAlchemy)"
        set_php_db_env
        MIGRATE_CMD=(alembic upgrade head)
        SEED_CMD=(python3 -m app.seed)
        START_CMD=(uvicorn app.main:app --host 127.0.0.1 --port "${PORT}" --workers "${BENCH_WORKERS}" --no-access-log)
        ;;
    *)
        echo "ERROR: Unknown backend '${BACKEND}'" >&2
        exit 1
        ;;
esac

export LARABENCH_BACKEND_LABEL

if [ ! -d "${FW_DIR}" ]; then
    echo "ERROR: Backend directory not found: ${FW_DIR}" >&2
    exit 1
fi

BACKEND_PID=""
FRONTEND_PID=""
BACKEND_LOG="/tmp/larabench-backend.log"

cleanup() {
    set +e
    if [ -n "${FRONTEND_PID}" ] && kill -0 "${FRONTEND_PID}" 2>/dev/null; then
        kill -TERM "${FRONTEND_PID}" 2>/dev/null || true
    fi
    if [ -n "${BACKEND_PID}" ] && kill -0 "${BACKEND_PID}" 2>/dev/null; then
        kill -TERM -- "-${BACKEND_PID}" 2>/dev/null || kill -TERM "${BACKEND_PID}" 2>/dev/null || true
    fi
    if [ "${IS_NGINX_FPM}" -eq 1 ]; then
        pkill -TERM nginx 2>/dev/null || true
        pkill -TERM php-fpm 2>/dev/null || true
    fi
    wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

recreate_db() {
    psql "${PG_URL_BASE}/postgres" -v ON_ERROR_STOP=1 -c \
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${DB_NAME}' AND pid <> pg_backend_pid();" >/dev/null
    psql "${PG_URL_BASE}/postgres" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"${DB_NAME}\";" >/dev/null
    psql "${PG_URL_BASE}/postgres" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"${DB_NAME}\" OWNER larabench;" >/dev/null
}

echo "============================================================"
echo "  Larabench Dev Environment"
echo "  Backend : ${LARABENCH_BACKEND_LABEL} (${BACKEND})"
echo "  Workers : ${BENCH_WORKERS}"
echo "  Seed    : ${SEED_ROWS} rows/table"
echo "  Frontend: http://localhost:${FRONTEND_PORT}"
echo "  API     : http://127.0.0.1:${PORT} (proxied via /api)"
echo "============================================================"

EXISTING_ROWS="0"
TABLE_EXISTS="$(psql "${PG_URL_BASE}/${DB_NAME}" -tAc "SELECT to_regclass('public.institutions') IS NOT NULL;" 2>/dev/null || echo "f")"
if [ "${RESET_DB}" = "1" ]; then
    echo "-> Resetting database '${DB_NAME}'..."
    recreate_db
    TABLE_EXISTS="f"
elif [ "${TABLE_EXISTS}" = "t" ]; then
    EXISTING_ROWS="$(psql "${PG_URL_BASE}/${DB_NAME}" -tAc "SELECT count(*) FROM institutions;" 2>/dev/null || echo "0")"
fi

if [ "${TABLE_EXISTS}" != "t" ] || [ "${EXISTING_ROWS}" -lt "${SEED_ROWS}" ]; then
    if [ "${TABLE_EXISTS}" = "t" ] && [ "${EXISTING_ROWS}" -lt "${SEED_ROWS}" ]; then
        echo "-> Existing DB has ${EXISTING_ROWS} rows (< ${SEED_ROWS}); recreating '${DB_NAME}' cleanly..."
        recreate_db
    fi
    echo "-> Running migrations for ${BACKEND}..."
    (cd "${FW_DIR}" && "${MIGRATE_CMD[@]}")
    echo "-> Seeding ${SEED_ROWS} rows/table for ${BACKEND}..."
    (cd "${FW_DIR}" && "${SEED_CMD[@]}")
else
    echo "-> Database already seeded with ${EXISTING_ROWS} rows/table. Skipping migrate & seed."
fi

if [ "${IS_NGINX_FPM}" -eq 1 ]; then
    mkdir -p /run/php
    PHP_VER="$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')"
    echo "-> Starting php-fpm${PHP_VER}..."
    "php-fpm${PHP_VER}" -D
    sleep 0.4
fi

echo "-> Starting ${LARABENCH_BACKEND_LABEL} on 127.0.0.1:${PORT}..."
(
    cd "${FW_DIR}"
    exec setsid "${START_CMD[@]}"
) >"${BACKEND_LOG}" 2>&1 &
BACKEND_PID=$!

# Wait for backend health check
echo -n "-> Waiting for API readiness"
READY=0
for _ in $(seq 1 90); do
    if ! kill -0 "${BACKEND_PID}" 2>/dev/null; then
        echo " FAILED!"
        echo "Backend exited unexpectedly. Logs:" >&2
        cat "${BACKEND_LOG}" >&2 || true
        exit 1
    fi
    if curl -fsS "http://127.0.0.1:${PORT}/api/hello" 2>/dev/null | grep -q "Hello, World!"; then
        READY=1
        break
    fi
    echo -n "."
    sleep 0.5
done
echo ""

if [ "${READY}" -ne 1 ]; then
    echo "ERROR: Backend failed health check at http://127.0.0.1:${PORT}/api/hello" >&2
    cat "${BACKEND_LOG}" >&2 || true
    exit 1
fi
echo "-> Backend is ready!"

# Install frontend dependencies inside the container if needed
cd /larabench/frontend
if [ ! -d node_modules/.bin ]; then
    echo "-> Installing frontend dependencies..."
    if [ -f package-lock.json ]; then
        npm ci
    else
        npm install
    fi
fi

echo "-> Starting React frontend on http://0.0.0.0:${FRONTEND_PORT} ..."
npm run dev -- --host 0.0.0.0 --port "${FRONTEND_PORT}" &
FRONTEND_PID=$!

echo ""
echo "Ready! Open http://localhost:${FRONTEND_PORT} in your browser."
echo "Press Ctrl+C to stop both frontend and backend."
echo ""

wait -n "${BACKEND_PID}" "${FRONTEND_PID}"
EXIT_CODE=$?
echo "A process exited (code ${EXIT_CODE}). Shutting down..."
if [ "${EXIT_CODE}" -ne 0 ] && [ -f "${BACKEND_LOG}" ]; then
    echo "--- Recent backend log ---" >&2
    tail -n 30 "${BACKEND_LOG}" >&2 || true
fi
exit "${EXIT_CODE}"
