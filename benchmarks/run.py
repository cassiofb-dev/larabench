import csv
import datetime as dt
import json
import os
import signal
import socket
import subprocess
import sys
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import psutil

ROOT = Path("/larabench")
RESULTS_DIR = ROOT / "results"
RAW_DIR = RESULTS_DIR / "raw"
HOST = "127.0.0.1"
PORT = int(os.getenv("PORT", "8000"))
BASE_URL = f"http://{HOST}:{PORT}"
PG_URL_BASE = "postgresql://larabench:larabench@127.0.0.1:5432"
DB_NAME = os.getenv("BENCH_DB", "larabench")
SEED_ROWS = int(os.getenv("SEED_ROWS", "1000000"))
WORKERS = int(os.getenv("BENCH_WORKERS", "4"))
USERS = int(os.getenv("BENCH_USERS", "20"))
SPAWN_RATE = int(os.getenv("BENCH_SPAWN_RATE", "10"))
DURATION = os.getenv("BENCH_DURATION", "15s")
CSV_LIMIT = int(os.getenv("CSV_LIMIT", "5000"))
CSV_USERS = int(os.getenv("BENCH_CSV_USERS", "4"))
BENCHMARK_SEED = os.getenv("BENCH_BENCHMARK_SEED", "1") == "1"
SAMPLE_INTERVAL = float(os.getenv("BENCH_SAMPLE_INTERVAL", "0.25"))

SCENARIOS = [
    s.strip()
    for s in os.getenv("BENCH_SCENARIOS", "hello,login,simple,paginated,complex,csv").split(",")
    if s.strip()
]

# Per-scenario concurrency overrides (keeps DB-heavy & CSV tests balanced)
SCENARIO_USERS = {
    "hello": USERS,
    "login": min(USERS, 16),
    "simple": USERS,
    "paginated": USERS,
    "complex": min(USERS, 10),
    "csv": CSV_USERS,
}


@dataclass
class FrameworkSpec:
    id: str
    label: str
    cwd: Path
    start_cmd: list[str]
    migrate_cmd: list[str]
    seed_cmd: list[str]
    proc_match: list[str] | None = None
    env_extra: dict[str, str] | None = None
    is_nginx_fpm: bool = False


def make_specs() -> list[FrameworkSpec]:
    fw = ROOT / "frameworks"
    return [
        FrameworkSpec(
            id="laravel-php",
            label="Laravel PHP (FPM + Nginx)",
            cwd=fw / "laravel-php",
            start_cmd=["bash", "-c", "nginx -c /larabench/docker/nginx-laravel-php.conf -g 'daemon off;'"],
            migrate_cmd=["php", "artisan", "migrate", "--force"],
            seed_cmd=["php", "artisan", "db:seed", "--force"],
            proc_match=["nginx", "php-fpm"],
            is_nginx_fpm=True,
        ),
        FrameworkSpec(
            id="laravel-octane-frankenphp",
            label="Laravel Octane (FrankenPHP)",
            cwd=fw / "laravel-octane-frankenphp",
            start_cmd=[
                "php",
                "artisan",
                "octane:frankenphp",
                "--host=127.0.0.1",
                f"--port={PORT}",
                f"--workers={WORKERS}",
                "--max-requests=1000000",
            ],
            migrate_cmd=["php", "artisan", "migrate", "--force"],
            seed_cmd=["php", "artisan", "db:seed", "--force"],
            proc_match=["frankenphp", "octane:frankenphp"],
        ),
        FrameworkSpec(
            id="laravel-octane-swoole",
            label="Laravel Octane (Swoole)",
            cwd=fw / "laravel-octane-swoole",
            start_cmd=[
                "php",
                "artisan",
                "octane:start",
                "--server=swoole",
                "--host=127.0.0.1",
                f"--port={PORT}",
                f"--workers={WORKERS}",
                "--max-requests=0",
            ],
            migrate_cmd=["php", "artisan", "migrate", "--force"],
            seed_cmd=["php", "artisan", "db:seed", "--force"],
            proc_match=["swoole", "octane:start"],
        ),
        FrameworkSpec(
            id="laravel-octane-roadrunner",
            label="Laravel Octane (RoadRunner)",
            cwd=fw / "laravel-octane-roadrunner",
            start_cmd=[
                "php",
                "artisan",
                "octane:start",
                "--server=roadrunner",
                "--host=127.0.0.1",
                f"--port={PORT}",
                f"--workers={WORKERS}",
                "--max-requests=0",
                "--rr-config=.rr.yaml",
            ],
            migrate_cmd=["php", "artisan", "migrate", "--force"],
            seed_cmd=["php", "artisan", "db:seed", "--force"],
            proc_match=["rr", "roadrunner", "roadrunner-worker"],
        ),
        FrameworkSpec(
            id="laravel-go",
            label="Laravel Go",
            cwd=fw / "laravel-go",
            start_cmd=["./bin/server", "serve", "--host=127.0.0.1", f"--port={PORT}"],
            migrate_cmd=["./bin/server", "migrate", "--force", "--no-interaction"],
            seed_cmd=["./bin/server", "db:seed", "--force", "--no-interaction"],
            env_extra={"GOMAXPROCS": str(WORKERS), "BCRYPT_ROUNDS": "10", "APP_PORT": str(PORT)},
        ),
        FrameworkSpec(
            id="laravel-rust",
            label="Laravel Rust",
            cwd=fw / "laravel-rust",
            start_cmd=["./target/release/laravel-rust", "serve", "--host=127.0.0.1", f"--port={PORT}"],
            migrate_cmd=["./target/release/laravel-rust", "migrate", "--force", "--no-interaction"],
            seed_cmd=["./target/release/laravel-rust", "db:seed", "--force", "--no-interaction"],
            env_extra={"TOKIO_WORKER_THREADS": str(WORKERS), "BCRYPT_ROUNDS": "10", "APP_PORT": str(PORT)},
        ),
        FrameworkSpec(
            id="nestjs",
            label="NestJS (TypeORM)",
            cwd=fw / "nestjs",
            start_cmd=["node", "dist/main.js"],
            migrate_cmd=["node", "dist/migrate.js"],
            seed_cmd=["node", "dist/seed.js"],
        ),
        FrameworkSpec(
            id="express",
            label="Express (Prisma)",
            cwd=fw / "express",
            start_cmd=["node", "src/server.js"],
            migrate_cmd=["npx", "prisma", "migrate", "deploy"],
            seed_cmd=["node", "src/seed.js"],
        ),
        FrameworkSpec(
            id="fastapi",
            label="FastAPI (SQLAlchemy)",
            cwd=fw / "fastapi",
            start_cmd=[
                "uvicorn",
                "app.main:app",
                "--host",
                HOST,
                "--port",
                str(PORT),
                "--workers",
                str(WORKERS),
                "--no-access-log",
            ],
            migrate_cmd=["alembic", "upgrade", "head"],
            seed_cmd=["python3", "-m", "app.seed"],
        ),
    ]


def db_env(
    db_name: str, extra: dict[str, str] | None = None, include_php_db: bool = True
) -> dict[str, str]:
    env = os.environ.copy()
    env.update(
        {
            "PORT": str(PORT),
            "APP_URL": BASE_URL,
            "DATABASE_URL": f"{PG_URL_BASE}/{db_name}",
            "SEED_ROWS": str(SEED_ROWS),
            "BCRYPT_ROUNDS": "10",
            "APP_KEY": "base64:bGFyYWJlbmNoLWJlbmNobWFyay1rZXktMzJieXRlcyE=",
            "APP_ENV": "production",
            "APP_DEBUG": "false",
        }
    )
    if include_php_db:
        env.update(
            {
                "DB_CONNECTION": "pgsql",
                "DB_HOST": "127.0.0.1",
                "DB_PORT": "5432",
                "DB_DATABASE": db_name,
                "DB_USERNAME": "larabench",
                "DB_PASSWORD": "larabench",
            }
        )
    else:
        env.pop("DB_CONNECTION", None)
    if extra:
        env.update(extra)
    return env


def psql_exec(sql: str, db: str = "postgres") -> str:
    return subprocess.check_output(
        ["psql", f"{PG_URL_BASE}/{db}", "-v", "ON_ERROR_STOP=1", "-tAc", sql],
        text=True,
    ).strip()


def recreate_db(db_name: str) -> None:
    psql_exec(
        f"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '{db_name}' AND pid <> pg_backend_pid();"
    )
    psql_exec(f'DROP DATABASE IF EXISTS "{db_name}";')
    psql_exec(f'CREATE DATABASE "{db_name}" OWNER larabench;')


def drop_db(db_name: str) -> None:
    psql_exec(
        f"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '{db_name}' AND pid <> pg_backend_pid();"
    )
    psql_exec(f'DROP DATABASE IF EXISTS "{db_name}";')


def wait_port_closed(timeout: float = 15.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex((HOST, PORT)) != 0:
                return
        time.sleep(0.2)


def wait_healthy(timeout: float = 45.0) -> bool:
    import urllib.request

    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{BASE_URL}/api/hello", timeout=3) as resp:
                if resp.status == 200 and b"Hello, World!" in resp.read():
                    return True
        except Exception:
            time.sleep(0.3)
    return False


def collect_target_procs(root_pid: int | None, is_nginx_fpm: bool) -> list[psutil.Process]:
    procs: dict[int, psutil.Process] = {}
    if root_pid:
        try:
            p = psutil.Process(root_pid)
            procs[p.pid] = p
            for child in p.children(recursive=True):
                procs[child.pid] = child
        except psutil.NoSuchProcess:
            pass

    if is_nginx_fpm:
        for p in psutil.process_iter(["pid", "name", "cmdline"]):
            try:
                name = (p.info.get("name") or "").lower()
                if "php-fpm" in name or "nginx" in name:
                    procs[p.pid] = p
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                pass

    return list(procs.values())


class ResourceSampler:
    def __init__(self, root_pid: int, is_nginx_fpm: bool = False, interval: float = SAMPLE_INTERVAL):
        self.root_pid = root_pid
        self.is_nginx_fpm = is_nginx_fpm
        self.interval = interval
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._rss_samples: list[float] = []
        self._cpu_samples: list[float] = []
        self._proc_cache: dict[int, psutil.Process] = {}

    def _prime(self) -> None:
        for p in collect_target_procs(self.root_pid, self.is_nginx_fpm):
            try:
                p.cpu_percent(interval=None)
                self._proc_cache[p.pid] = p
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                pass

    def _sample_once(self) -> tuple[float, float]:
        current = collect_target_procs(self.root_pid, self.is_nginx_fpm)
        total_rss = 0.0
        total_cpu = 0.0
        max_cpu = float((os.cpu_count() or 1) * 100)
        for p in current:
            cached = self._proc_cache.get(p.pid)
            if cached is None:
                try:
                    p.cpu_percent(interval=None)
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    continue
                self._proc_cache[p.pid] = p
                cached = p
                try:
                    total_rss += cached.memory_info().rss / (1024 * 1024)
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    self._proc_cache.pop(p.pid, None)
                continue
            try:
                total_rss += cached.memory_info().rss / (1024 * 1024)
                pct = cached.cpu_percent(interval=None)
                if 0.0 <= pct <= max_cpu:
                    total_cpu += pct
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                self._proc_cache.pop(p.pid, None)
        return total_rss, min(total_cpu, max_cpu)

    def measure_idle(self, samples: int = 5) -> float:
        self._prime()
        vals = []
        for _ in range(samples):
            time.sleep(0.4)
            rss, _ = self._sample_once()
            vals.append(rss)
        return round(sum(vals) / max(len(vals), 1), 2)

    def start(self) -> None:
        self._rss_samples.clear()
        self._cpu_samples.clear()
        self._stop.clear()
        self._prime()

        def _loop() -> None:
            while not self._stop.is_set():
                time.sleep(self.interval)
                rss, cpu = self._sample_once()
                if rss > 0:
                    self._rss_samples.append(rss)
                    self._cpu_samples.append(cpu)

        self._thread = threading.Thread(target=_loop, daemon=True)
        self._thread.start()

    def stop(self) -> dict[str, float]:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=5)
        rss = self._rss_samples or [0.0]
        cpu = self._cpu_samples or [0.0]
        return {
            "ram_avg_mb": round(sum(rss) / len(rss), 2),
            "ram_peak_mb": round(max(rss), 2),
            "cpu_avg_pct": round(sum(cpu) / len(cpu), 2),
            "cpu_peak_pct": round(max(cpu), 2),
            "samples": len(rss),
        }


def start_server(spec: FrameworkSpec, log_path: Path) -> subprocess.Popen:
    include_php_db = spec.id not in ("laravel-go", "laravel-rust")
    env = db_env(DB_NAME, spec.env_extra, include_php_db=include_php_db)
    if spec.is_nginx_fpm:
        subprocess.run(["mkdir", "-p", "/run/php"], check=False)
        php_ver = subprocess.check_output(
            ["php", "-r", 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;'], text=True
        ).strip()
        subprocess.run([f"php-fpm{php_ver}", "-D"], env=env, check=True)
        time.sleep(0.5)

    log_file = log_path.open("wb")
    proc = subprocess.Popen(
        spec.start_cmd,
        cwd=str(spec.cwd),
        env=env,
        stdout=log_file,
        stderr=subprocess.STDOUT,
        preexec_fn=os.setsid,
    )
    proc._larabench_log = log_file  # type: ignore[attr-defined]
    return proc


def stop_server(spec: FrameworkSpec, proc: subprocess.Popen | None) -> None:
    if proc and proc.poll() is None:
        try:
            os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
            proc.wait(timeout=8)
        except Exception:
            try:
                os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
            except Exception:
                pass
    if proc is not None and hasattr(proc, "_larabench_log"):
        try:
            proc._larabench_log.close()  # type: ignore[attr-defined]
        except Exception:
            pass
    if spec.is_nginx_fpm:
        subprocess.run(["pkill", "-TERM", "nginx"], check=False)
        subprocess.run(["pkill", "-TERM", "php-fpm"], check=False)
        time.sleep(0.5)
        subprocess.run(["pkill", "-KILL", "nginx"], check=False)
        subprocess.run(["pkill", "-KILL", "php-fpm"], check=False)
    wait_port_closed()


def smoke_test(spec: FrameworkSpec) -> dict[str, Any]:
    import urllib.request

    results: dict[str, Any] = {}

    def req(method: str, path: str, body: dict | None = None):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        headers = {"Content-Type": "application/json", "Accept": "application/json"} if body is not None else {}
        r = urllib.request.Request(f"{BASE_URL}{path}", data=data, headers=headers, method=method)
        with urllib.request.urlopen(r, timeout=30) as resp:
            return resp.status, resp.headers.get("Content-Type", ""), resp.read()

    checks = [
        ("hello", "GET", "/api/hello", None, lambda s, ct, b: s == 200 and json.loads(b).get("message") == "Hello, World!"),
        ("login", "POST", "/api/login", {"username": "test", "password": "test"}, lambda s, ct, b: s == 200 and "token" in json.loads(b)),
        ("simple", "GET", "/api/simple", None, lambda s, ct, b: s == 200 and all(len(json.loads(b)[k]) == 20 for k in ("institutions", "customers", "accounts", "ledger_entries", "settlements"))),
        ("paginated", "GET", "/api/paginated?page=2&per_page=10", None, lambda s, ct, b: s == 200 and len(json.loads(b)["settlements"]["data"]) == 10 and json.loads(b)["settlements"]["has_more"] is True),
        ("complex", "GET", "/api/complex?country=US&status=settled&days=30", None, lambda s, ct, b: s == 200 and len(json.loads(b)["summary"]) > 0 and len(json.loads(b)["top_institutions"]) > 0),
        ("csv", "GET", "/api/report/csv?limit=100&country=US", None, lambda s, ct, b: s == 200 and "text/csv" in ct and len(b.decode("utf-8").strip().splitlines()) == 101),
    ]

    for name, method, path, body, validator in checks:
        try:
            s, ct, b = req(method, path, body)
            ok = validator(s, ct, b)
            results[name] = {"ok": bool(ok), "status": s, "bytes": len(b)}
            if not ok:
                results[name]["sample"] = b[:250].decode("utf-8", errors="replace")
        except Exception as exc:
            results[name] = {"ok": False, "error": str(exc)}

    return results


def parse_locust_stats(prefix: Path) -> dict[str, Any]:
    stats_file = Path(f"{prefix}_stats.csv")
    if not stats_file.exists():
        return {"error": "stats csv missing"}
    with stats_file.open() as f:
        rows = list(csv.DictReader(f))
    agg = next((r for r in rows if r.get("Name") == "Aggregated"), None)
    if not agg:
        return {"error": "no aggregated row"}
    req_count = int(float(agg.get("Request Count", 0) or 0))
    fail_count = int(float(agg.get("Failure Count", 0) or 0))
    return {
        "requests": req_count,
        "failures": fail_count,
        "error_rate_pct": round((fail_count / req_count * 100.0) if req_count else 0.0, 2),
        "rps": round(float(agg.get("Requests/s", 0) or 0), 2),
        "avg_ms": round(float(agg.get("Average Response Time", 0) or 0), 2),
        "min_ms": round(float(agg.get("Min Response Time", 0) or 0), 2),
        "p50_ms": round(float(agg.get("50%", 0) or 0), 2),
        "p95_ms": round(float(agg.get("95%", 0) or 0), 2),
        "p99_ms": round(float(agg.get("99%", 0) or 0), 2),
        "max_ms": round(float(agg.get("Max Response Time", 0) or 0), 2),
        "avg_bytes": round(float(agg.get("Average Content Size", 0) or 0), 1),
    }


def benchmark_migrate_and_seed(spec: FrameworkSpec, target_db: str) -> dict[str, Any]:
    include_php_db = spec.id not in ("laravel-go", "laravel-rust")
    env = db_env(target_db, spec.env_extra, include_php_db=include_php_db)
    recreate_db(target_db)

    t0 = time.perf_counter()
    subprocess.run(spec.migrate_cmd, cwd=str(spec.cwd), env=env, check=True)
    migrate_s = round(time.perf_counter() - t0, 3)

    t1 = time.perf_counter()
    subprocess.run(spec.seed_cmd, cwd=str(spec.cwd), env=env, check=True)
    seed_s = round(time.perf_counter() - t1, 3)

    counts = {}
    for tbl in ("institutions", "customers", "accounts", "ledger_entries", "settlements"):
        counts[tbl] = int(psql_exec(f"SELECT count(*) FROM {tbl};", db=target_db))

    return {"migrate_seconds": migrate_s, "seed_seconds": seed_s, "row_counts": counts}


def render_markdown(data: dict[str, Any]) -> str:
    sw = data["versions"]["software"]
    lines = [
        "# Larabench Results",
        "",
        f"- **Generated at (UTC):** `{data['generated_at']}`",
        f"- **Ubuntu:** `{sw['ubuntu']}` (codename `{sw['ubuntu_codename']}`, kernel `{sw['kernel']}`, arch `{sw['arch']}`)",
        f"- **Resources:** `{sw['cpu_count']}` CPUs, `{sw['memory_gb']} GB` RAM",
        f"- **Load config:** workers=`{data['config']['workers']}`, users=`{data['config']['users']}`, csv_users=`{data['config']['csv_users']}`, csv_limit=`{data['config']['csv_limit']}`, duration=`{data['config']['duration']}`, seed_rows_per_table=`{data['config']['seed_rows']:,}`",
        "",
        "## Software Versions",
        "",
        "| Software | Version |",
        "| --- | --- |",
    ]
    for k in (
        "ubuntu",
        "postgresql",
        "php",
        "swoole",
        "nginx",
        "frankenphp",
        "roadrunner",
        "composer",
        "laravel_cli",
        "go",
        "rustc",
        "cargo",
        "node",
        "npm",
        "python",
        "locust",
    ):
        lines.append(f"| `{k}` | `{sw.get(k, 'unknown')}` |")

    lines += ["", "## Framework & Key Package Versions", "", "| Framework | Runtime | ORM | Packages |", "| --- | --- | --- | --- |"]
    for fw_id, info in data["versions"]["frameworks"].items():
        pkgs = ", ".join(f"`{k}@{v}`" for k, v in info["packages"].items()) or "_none detected_"
        lines.append(f"| `{fw_id}` | {info['runtime']} | {info['orm']} | {pkgs} |")

    # Migration & seeding table
    lines += [
        "",
        "## Use Cases 3 & 4: Migrations & Seeding (1M rows × 5 tables = 5M financial rows)",
        "",
        "| Framework | Migrate (s) | Seed (s) | Rows/table verified |",
        "| --- | ---: | ---: | --- |",
    ]
    for r in data["results"]:
        ms = r.get("migrate_seed")
        if ms and "migrate_seconds" in ms:
            rc = ms.get("row_counts", {})
            ok = all(v >= data["config"]["seed_rows"] for v in rc.values()) if rc else False
            min_cnt = min(rc.values()) if rc else 0
            lines.append(
                f"| {r['label']} | {ms['migrate_seconds']:.2f} | {ms['seed_seconds']:.2f} | {'✅' if ok else '❌'} `{min_cnt:,}` |"
            )
        else:
            lines.append(f"| {r['label']} | - | - | skipped/error |")

    # Per-scenario tables
    for sc in data["config"]["scenarios"]:
        lines += [
            "",
            f"## Scenario: `{sc}`",
            "",
            "| Framework | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Err % | Idle RAM (MB) | Avg RAM (MB) | Peak RAM (MB) | Avg CPU % | Peak CPU % |",
            "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
        ]
        rows = sorted(
            data["results"],
            key=lambda x: x.get("scenarios", {}).get(sc, {}).get("rps", 0),
            reverse=True,
        )
        for r in rows:
            s = r.get("scenarios", {}).get(sc)
            if not s or "rps" not in s:
                lines.append(f"| {r['label']} | ERROR | - | - | - | - | - | - | - | - | - | - |")
                continue
            res = s["resources"]
            lines.append(
                f"| {r['label']} | {s['rps']:.2f} | {s['avg_ms']:.2f} | {s['p50_ms']:.2f} | "
                f"{s['p95_ms']:.2f} | {s['p99_ms']:.2f} | {s['error_rate_pct']:.2f} | "
                f"{r['idle_ram_mb']:.1f} | {res['ram_avg_mb']:.1f} | {res['ram_peak_mb']:.1f} | "
                f"{res['cpu_avg_pct']:.1f} | {res['cpu_peak_pct']:.1f} |"
            )

    return "\n".join(lines) + "\n"


def main() -> None:
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    sys.path.insert(0, str(ROOT / "benchmarks"))
    from versions import collect_versions

    all_specs = make_specs()
    selected = os.getenv("BENCH_FRAMEWORKS", "").strip()
    if selected:
        wanted = {x.strip() for x in selected.split(",") if x.strip()}
        specs = [s for s in all_specs if s.id in wanted]
    else:
        specs = all_specs

    versions = collect_versions()
    print(f"=== Larabench starting ({len(specs)} frameworks, {len(SCENARIOS)} scenarios) ===", flush=True)

    # Ensure shared DB exists and has >= SEED_ROWS per table
    ensure_shared_seeded = False
    try:
        cnt = int(psql_exec("SELECT count(*) FROM institutions;", db=DB_NAME))
        ensure_shared_seeded = cnt >= SEED_ROWS
    except Exception:
        ensure_shared_seeded = False

    if not ensure_shared_seeded:
        print(f"Seeding shared database `{DB_NAME}` with {SEED_ROWS:,} rows/table...", flush=True)
        seed_spec = next((s for s in all_specs if s.id == "fastapi"), all_specs[0])
        benchmark_migrate_and_seed(seed_spec, DB_NAME)

    report: dict[str, Any] = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "config": {
            "workers": WORKERS,
            "users": USERS,
            "spawn_rate": SPAWN_RATE,
            "duration": DURATION,
            "csv_limit": CSV_LIMIT,
            "csv_users": CSV_USERS,
            "seed_rows": SEED_ROWS,
            "scenarios": SCENARIOS,
        },
        "versions": versions,
        "results": [],
    }

    for spec in specs:
        print(f"\n>>> [{spec.id}] {spec.label}", flush=True)
        entry: dict[str, Any] = {"id": spec.id, "label": spec.label, "scenarios": {}}

        if BENCHMARK_SEED:
            tmp_db = f"larabench_seed_{spec.id.replace('-', '_')}"
            try:
                print(f"  - Timing migrate & seed in `{tmp_db}`...", flush=True)
                entry["migrate_seed"] = benchmark_migrate_and_seed(spec, tmp_db)
                print(
                    f"    migrate={entry['migrate_seed']['migrate_seconds']}s seed={entry['migrate_seed']['seed_seconds']}s",
                    flush=True,
                )
            except Exception as exc:
                print(f"    migrate/seed ERROR: {exc}", flush=True)
                entry["migrate_seed"] = {"error": str(exc)}
            finally:
                try:
                    drop_db(tmp_db)
                except Exception:
                    pass

        proc: subprocess.Popen | None = None
        server_log = RAW_DIR / f"{spec.id}.server.log"
        try:
            wait_port_closed()
            proc = start_server(spec, server_log)
            if not wait_healthy(timeout=45.0):
                out = ""
                if server_log.exists():
                    out = server_log.read_text(errors="replace")[:2000]
                raise RuntimeError(f"Server failed health check. Output:\n{out}")

            entry["smoke"] = smoke_test(spec)
            failed_smoke = [k for k, v in entry["smoke"].items() if not v.get("ok")]
            if failed_smoke:
                print(f"  - WARNING smoke failures: {failed_smoke} -> {entry['smoke']}", flush=True)
            else:
                print("  - Smoke test: all 6 endpoints OK", flush=True)

            sampler = ResourceSampler(proc.pid, is_nginx_fpm=spec.is_nginx_fpm)
            entry["idle_ram_mb"] = sampler.measure_idle(samples=5)
            print(f"  - Idle RAM: {entry['idle_ram_mb']} MB", flush=True)

            for sc in SCENARIOS:
                users = SCENARIO_USERS.get(sc, USERS)
                prefix = RAW_DIR / f"{spec.id}_{sc}"
                locust_env = os.environ.copy()
                locust_env["SCENARIO"] = sc
                locust_env["CSV_LIMIT"] = str(CSV_LIMIT)

                print(f"  - Scenario `{sc}` (users={users}, duration={DURATION})...", flush=True)
                sampler.start()
                subprocess.run(
                    [
                        "locust",
                        "-f",
                        str(ROOT / "benchmarks" / "locustfile.py"),
                        "--headless",
                        "--host",
                        BASE_URL,
                        "-u",
                        str(users),
                        "-r",
                        str(min(SPAWN_RATE, users)),
                        "-t",
                        DURATION,
                        "--only-summary",
                        "--csv",
                        str(prefix),
                    ],
                    env=locust_env,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                    check=False,
                )
                resources = sampler.stop()
                stats = parse_locust_stats(prefix)
                stats["resources"] = resources
                stats["users"] = users
                entry["scenarios"][sc] = stats
                if "rps" in stats:
                    print(
                        f"    rps={stats['rps']} p50={stats['p50_ms']}ms p95={stats['p95_ms']}ms "
                        f"err={stats['error_rate_pct']}% ram_avg={resources['ram_avg_mb']}MB "
                        f"ram_peak={resources['ram_peak_mb']}MB cpu_avg={resources['cpu_avg_pct']}%",
                        flush=True,
                    )
                else:
                    print(f"    ERROR: {stats}", flush=True)
        except Exception as exc:
            print(f"  - ERROR: {exc}", flush=True)
            entry["error"] = str(exc)
        finally:
            stop_server(spec, proc)

        report["results"].append(entry)
        # Incremental save after each framework
        (RESULTS_DIR / "latest.json").write_text(json.dumps(report, indent=2))
        (RESULTS_DIR / "RESULTS.md").write_text(render_markdown(report))

    ts = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%d_%H%M%S")
    (RESULTS_DIR / f"run_{ts}.json").write_text(json.dumps(report, indent=2))
    print(f"\n=== Completed! Results written to {RESULTS_DIR}/RESULTS.md and latest.json ===", flush=True)


if __name__ == "__main__":
    main()
