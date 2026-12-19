# Larabench

Cross-language web framework benchmark comparing **Laravel PHP**, **Laravel Octane (FrankenPHP, Swoole, RoadRunner)**, **Laravel Go**, **Laravel Rust**, **NestJS**, **Express**, and **FastAPI** against **PostgreSQL 18** inside a single reproducible **Ubuntu 26.04 LTS (`ubuntu:resolute`)** Docker image, load-tested with **Locust**.

## Frameworks Under Test

| # | Directory | Framework | Server / Runtime | ORM |
| --- | --- | --- | --- | --- |
| 1 | [`frameworks/laravel-php`](frameworks/laravel-php) | Laravel PHP | PHP-FPM + Nginx | Eloquent |
| 2 | [`frameworks/laravel-octane-frankenphp`](frameworks/laravel-octane-frankenphp) | Laravel Octane | FrankenPHP | Eloquent |
| 3 | [`frameworks/laravel-octane-swoole`](frameworks/laravel-octane-swoole) | Laravel Octane | Swoole | Eloquent |
| 4 | [`frameworks/laravel-octane-roadrunner`](frameworks/laravel-octane-roadrunner) | Laravel Octane | RoadRunner | Eloquent |
| 5 | [`frameworks/laravel-go`](frameworks/laravel-go) | Laravel Go (`0.x`) | Native `net/http` | Laravel Go DB / Models |
| 6 | [`frameworks/laravel-rust`](frameworks/laravel-rust) | Laravel Rust (`0.x`) | Tokio + Axum | Laravel Rust DB / Models |
| 7 | [`frameworks/nestjs`](frameworks/nestjs) | NestJS | Node.js | TypeORM (`@nestjs/typeorm`)* |
| 8 | [`frameworks/express`](frameworks/express) | Express | Node.js | Prisma |
| 9 | [`frameworks/fastapi`](frameworks/fastapi) | FastAPI | Uvicorn (async) | SQLAlchemy 2.0 + `asyncpg` |

> *NestJS uses **TypeORM** because it is the official, most-widely adopted ORM specifically within the NestJS ecosystem (`@nestjs/typeorm`). Express uses **Prisma**, the most downloaded ORM overall in Node.js/TypeScript. FastAPI uses **SQLAlchemy 2.0** (async), the most widely used Python ORM.

## Use Cases

1. **Hello World JSON** — `GET /api/hello`
2. **Simple Login** — `POST /api/login` (`test` / `test`, bcrypt-verified against PostgreSQL `users` table)
3. **Migration** — 5 related financial tables (`institutions`, `customers`, `accounts`, `ledger_entries`, `settlements`) + `users` + FKs + indexes
4. **Seeding** — 1,000,000 rows per financial table (**5,000,000 financial rows** total) + `test` user
5. **Simple 5-Model Return** — `GET /api/simple` (20 rows per model)
6. **Paginated 5-Model Return** — `GET /api/paginated?page=1&per_page=25` (all 5 models, `LIMIT per_page + 1` cursor-style `has_more`)
7. **Complex 5-Model Query** — `GET /api/complex?country=US&status=settled&days=30` (5-table JOIN, WHERE, GROUP BY, SUM, AVG, MAX, top 10 institutions)
8. **CSV Report Generator** — `GET /api/report/csv?limit=10000&country=US` (streamed RFC 4180 CSV joining all 5 tables)

## Reproducible Docker Workflow

Everything runs inside a single Docker image built from `ubuntu:resolute`:

```bash
# 1. Build the image (installs PostgreSQL 18, PHP 8.5, Swoole, FrankenPHP, RoadRunner,
#    Go, Rust >= 1.99, Laravel CLI, Node.js, Python 3.14, Locust, and all 9 framework deps)
docker build -t larabench:resolute .

# 2. Run the full benchmark suite (migrations, seeding >= 1M rows/table, Locust tests,
#    CPU & RAM sampling for idle / avg / peak, version inventory)
docker run --rm --name larabench \
  -v "$(pwd)/results:/larabench/results" \
  larabench:resolute

# Optional: run a subset of frameworks or tune load/duration/workers
docker run --rm --name larabench \
  -e BENCH_FRAMEWORKS="laravel-go,laravel-rust,fastapi" \
  -e BENCH_WORKERS=4 \
  -e BENCH_USERS=25 \
  -e BENCH_DURATION=20s \
  -v "$(pwd)/results:/larabench/results" \
  larabench:resolute
```

## Results

Full benchmark output (versions, latencies, p50/p95/p99, error rates, CPU avg/peak, RAM idle/avg/peak) is committed in:
- [`results/RESULTS.md`](results/RESULTS.md) — Human-readable tables with versions, throughput, latency percentiles, CPU, and memory (idle / average / peak)
- [`results/latest.json`](results/latest.json) — Machine-readable full output including exact software, framework, and package versions

### Latest Headline Summary (`ubuntu:resolute` · PostgreSQL 18.7 · 1M rows/table · 0.00% error rate)

| Framework | Hello (RPS) | Login (RPS) | Simple (RPS) | Paginated (RPS) | Complex (RPS) | CSV 5k (RPS) | Idle RAM (MB) | Migrate / Seed (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Laravel Go** (`v0.4.0`) | **10,182.6** | 88.5 | 7,101.2 | **6,042.1** | 15.4 | **58.6** | 45.9 | **0.03** / 44.27 |
| **Laravel Rust** (`v0.4.0`) | 10,086.9 | **303.9** | **7,344.3** | 5,676.7 | **16.9** | 56.5 | **44.8** | 0.07 / **44.12** |
| **FastAPI** (`SQLAlchemy 2.1`) | 9,808.4 | 85.4 | 1,281.8 | 1,025.6 | 13.3 | 46.5 | 398.4 | 0.37 / 45.01 |
| **Express** (`Prisma 6.19`) | 8,372.7 | 18.3 | 914.6 | 786.4 | 15.2 | 5.6 | 102.4 | 1.10 / 45.20 |
| **Laravel Octane (FrankenPHP)** | 7,924.0 | 90.8 | 595.0 | 490.4 | 10.7 | 52.2 | 323.9 | 0.34 / 45.09 |
| **Laravel Octane (Swoole)** | 6,487.2 | 99.2 | 654.3 | 537.4 | 10.6 | 45.4 | 1,113.7 | 0.34 / 45.05 |
| **NestJS** (`TypeORM 0.3.31`) | 6,167.5 | 18.2 | 729.5 | 624.8 | 14.0 | 28.7 | 116.4 | 0.29 / 44.83 |
| **Laravel PHP** (`FPM + Nginx`) | 3,596.8 | 264.8 | 602.2 | 560.6 | 12.8 | 47.7 | 506.7 | 0.33 / 45.48 |
| **Laravel Octane (RoadRunner)** | 3,354.8 | 95.8 | 705.5 | 614.2 | 11.1 | 51.1 | 539.2 | 0.34 / 44.87 |

> **Methodology & fairness notes**
> - `BENCH_WORKERS=4`, `BENCH_USERS=20` (`16` login, `10` complex, `4` CSV @ `limit=5000`), `BENCH_DURATION=12s`, `BCRYPT_ROUNDS=10`, PostgreSQL `18.7` (`--shm-size=1g`, `shared_buffers=512MB`).
> - Laravel PHP runs behind Nginx `1.28.3` + PHP-FPM (`pm=static`, `pm.max_children=16`), which gives it more parallel CPU capacity on blocking bcrypt (`login`).
> - Laravel Rust uses Tokio's blocking thread pool for `hash::check`, allowing it to parallelize bcrypt across available CPUs (1463.8% avg CPU on `login`).
> - Express and NestJS run single-process Node.js `v22.22.1` with pure-JS `bcryptjs`, explaining their ~18 RPS bcrypt ceiling. Express's CSV endpoint uses Prisma ORM nested `include` joins (peaking at 1,169.9 MB RAM), while Laravel Go/Rust/PHP/Octane/NestJS/FastAPI stream joined rows directly.
> - FrankenPHP `v1.14.2` bundles PHP `8.6.1` internally; PHP-FPM, Swoole `6.3.2`, and RoadRunner `3.5.0` run on system PHP `8.5.4`.

## Project Structure

```text
larabench/
├── Dockerfile                # Reproducible ubuntu:resolute image with all runtimes & Postgres 18
├── docker/                   # PostgreSQL config, Nginx config, entrypoint scripts
├── benchmarks/               # Locustfile, framework lifecycle adapters, resource sampler & runner
├── frameworks/
│   ├── laravel-php/
│   ├── laravel-octane-frankenphp/
│   ├── laravel-octane-swoole/
│   ├── laravel-octane-roadrunner/
│   ├── laravel-go/
│   ├── laravel-rust/
│   ├── nestjs/
│   ├── express/
│   └── fastapi/
├── results/                  # Generated RESULTS.md & JSON reports
├── AGENTS.md                 # AI agent context & conventions
├── .gitignore                # Unified ignore rules
└── README.md                 # This file
```

## References

- [Laravel Documentation Index](https://laravel.com/llms.txt)
- [Express Documentation Index](https://expressjs.com/llms.txt)
- [Locust Documentation Index](https://docs.locust.io/en/stable/llms.txt)
- [Next.js Documentation Index](https://nextjs.org/llms.txt)
- [Docker Hub Index](https://hub.docker.com/llms.txt)
