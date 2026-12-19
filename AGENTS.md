# AGENTS.md — Larabench Project Context & Guidelines

This file provides canonical project context, architecture rules, and best practices for AI agents working on **Larabench**.

## Purpose

Larabench benchmarks **9 web frameworks** on **8 identical use cases** inside a single reproducible Docker image based on `ubuntu:resolute` (Ubuntu 26.04.1 LTS), using **PostgreSQL 18** and **Locust**.

## Frameworks (`frameworks/`)

| Folder | Framework | Runtime / Server | ORM / DB Layer |
| --- | --- | --- | --- |
| `laravel-php` | Laravel PHP | PHP 8.5 + PHP-FPM + Nginx | Eloquent |
| `laravel-octane-frankenphp` | Laravel Octane | FrankenPHP (worker mode) | Eloquent |
| `laravel-octane-swoole` | Laravel Octane | Swoole (worker mode) | Eloquent |
| `laravel-octane-roadrunner` | Laravel Octane | RoadRunner (worker mode) | Eloquent |
| `laravel-go` | Laravel Go (`0.x`) | Native `net/http` (goroutines) | Laravel Go DB / Models |
| `laravel-rust` | Laravel Rust (`0.x`) | Tokio + Axum | Laravel Rust DB / Models |
| `nestjs` | NestJS | Node.js | TypeORM (`@nestjs/typeorm`) |
| `express` | Express | Node.js | Prisma |
| `fastapi` | FastAPI | Python 3.14 + Uvicorn | SQLAlchemy 2.0 (async + `asyncpg`) |

## Database Schema (PostgreSQL 18)

All frameworks share the exact same schema and column names:

1. `users` (auth table for UC2): `id`, `username` (UNIQUE), `email` (UNIQUE), `password` (bcrypt hash), `created_at`, `updated_at`
   - Default seeded user: username `test`, email `test@larabench.local`, password `test`
2. `institutions` (1,000,000 rows): `id`, `code` (UNIQUE), `name`, `country` (CHAR(2)), `swift_code`, `status`, `created_at`, `updated_at`
3. `customers` (1,000,000 rows): `id`, `institution_id` (FK → `institutions`), `tax_id`, `full_name`, `email`, `risk_tier`, `status`, `created_at`, `updated_at`
4. `accounts` (1,000,000 rows): `id`, `customer_id` (FK → `customers`), `institution_id` (FK → `institutions`), `account_number`, `account_type`, `currency` (CHAR(3)), `balance_cents` (BIGINT), `status`, `created_at`, `updated_at`
5. `ledger_entries` (1,000,000 rows): `id`, `account_id` (FK → `accounts`), `reference_code`, `entry_type`, `amount_cents` (BIGINT), `currency` (CHAR(3)), `category`, `description`, `occurred_at`, `created_at`, `updated_at`
6. `settlements` (1,000,000 rows): `id`, `ledger_entry_id` (FK → `ledger_entries`), `account_id` (FK → `accounts`), `institution_id` (FK → `institutions`), `status`, `settled_amount_cents` (BIGINT), `fee_cents` (BIGINT), `settlement_batch`, `settled_at`, `created_at`, `updated_at`

Indexes (required in every framework's migration):
- `institutions(country)`
- `customers(institution_id)`, `customers(risk_tier)`
- `accounts(customer_id)`, `accounts(institution_id)`, `accounts(currency, account_type)`
- `ledger_entries(account_id)`, `ledger_entries(occurred_at)`
- `settlements(ledger_entry_id)`, `settlements(account_id)`, `settlements(institution_id)`, `settlements(status, settled_at)`

## Use Cases & Shared HTTP API Contract

Every framework listens on `http://127.0.0.1:8000` (configurable via `PORT` env var) and reads `DATABASE_URL` (plus standard Laravel `DB_*` env vars where used).

1. **UC1 — Hello World JSON**: `GET /api/hello` → `200 {"message":"Hello, World!"}`
2. **UC2 — Simple Login**: `POST /api/login` with JSON `{"username":"test","password":"test"}` → looks up `users` by `username`, verifies bcrypt password hash, returns `200 {"token":"...","user":{"id":...,"username":"test","email":"test@larabench.local"}}` or `401 {"error":"Invalid credentials"}`.
3. **UC3 — Migrations**: Each framework provides its own native migration command/files to create `users` + the 5 financial tables + FKs + indexes.
4. **UC4 — Seeding**: Each framework provides its own native seeder command that inserts the `test` user and **at least 1,000,000 rows per financial table** (5,000,000 financial rows total). Deterministic data via PostgreSQL `generate_series` or chunked bulk inserts so seeding is fast and identical across frameworks.
5. **UC5 — Simple 5-model return**: `GET /api/simple` → returns 20 rows from each of the 5 models (`id ASC LIMIT 20`):
   ```json
   {
     "institutions": [...],
     "customers": [...],
     "accounts": [...],
     "ledger_entries": [...],
     "settlements": [...]
   }
   ```
6. **UC6 — Paginated 5-model return**: `GET /api/paginated?page=1&per_page=25` → returns paginated results (`per_page` clamped 1..100, `page` >= 1) using `LIMIT per_page + 1 OFFSET (page - 1) * per_page` (or equivalent `simplePaginate`) for each of the 5 models ordered by `id ASC`:
   ```json
   {
     "page": 1,
     "per_page": 25,
     "institutions": {"data": [...], "has_more": true},
     "customers": {"data": [...], "has_more": true},
     "accounts": {"data": [...], "has_more": true},
     "ledger_entries": {"data": [...], "has_more": true},
     "settlements": {"data": [...], "has_more": true}
   }
   ```
7. **UC7 — Complex 5-model return**: `GET /api/complex?country=US&status=settled&days=30` → joins all 5 models, filters by `institutions.country`, `settlements.status`, and `settlements.settled_at`, returns:
   - `summary`: grouped by `country`, `risk_tier`, `currency`, `account_type` with `entry_count`, `total_settled_cents`, `total_fees_cents`, `avg_amount_cents`, `max_settled_cents` (`ORDER BY total_settled_cents DESC LIMIT 50`)
   - `top_institutions`: top 10 institutions with `institution_id`, `code`, `name`, `customer_count`, `account_count`, `settlement_count`, `total_settled_cents`
8. **UC8 — CSV Report Generator**: `GET /api/report/csv?limit=10000&country=US` (`limit` clamped 1..100000) → streams RFC 4180 CSV (`Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="financial_report.csv"`) joining all 5 tables with header:
   `settlement_id,settlement_batch,status,settled_amount_cents,fee_cents,settled_at,ledger_entry_id,reference_code,entry_type,amount_cents,category,account_id,account_number,account_type,currency,customer_id,full_name,risk_tier,institution_id,institution_code,institution_name,country`

## Rules & Best Practices

- **Reproducibility first**: Everything runs inside the `larabench:resolute` Docker image (`Dockerfile`). Never rely on host-installed runtimes.
- **Fairness**:
  - Use identical database schema, indexes, and 1M-row-per-table dataset.
  - Keep `BENCH_WORKERS` explicit and record worker counts in results.
  - Do NOT cheat with hardcoded JSON caches, skipped password hashing, or missing joins.
  - Always stream or properly format the CSV response with real database rows.
- **Observability**: Every benchmark run records Ubuntu version, software versions, framework/package versions, RPS, latency (avg, p50, p95, p99), error rate, CPU (avg/peak), and RAM RSS (idle/avg/peak) across the **entire process tree**.
- **Laravel Go & Rust**: Check official Markdown docs at `https://laravel.com/go/docs.md` and `https://laravel.com/rust/docs.md` before changing framework APIs (both are `0.x` beta and evolve rapidly).
- **Laravel PHP vs Octane**: `laravel-php` runs behind Nginx + PHP-FPM (`pm=static`). Octane variants run their native worker servers (`frankenphp`, `swoole`, `roadrunner`). Keep application code identical across all 4 Laravel PHP variants.
- **Documentation**: Keep `README.md`, `results/RESULTS.md`, and `results/latest.json` in sync after running benchmarks.
