# Larabench Results

- **Generated at (UTC):** `2026-12-18T22:31:27.251612+00:00`
- **Ubuntu:** `Ubuntu 26.04.1 LTS` (codename `resolute`, kernel `7.3.9-1-cachyos`, arch `x86_64`)
- **Resources:** `16` CPUs, `31.26 GB` RAM
- **Load config:** workers=`4`, users=`20`, csv_users=`4`, csv_limit=`5000`, duration=`12s`, seed_rows_per_table=`1,000,000`

## Software Versions

| Software | Version |
| --- | --- |
| `ubuntu` | `Ubuntu 26.04.1 LTS` |
| `postgresql` | `psql (PostgreSQL) 18.7 (Ubuntu 18.7-0ubuntu0.26.04.1)` |
| `php` | `PHP 8.5.4 (cli) (built: Dec  6 2026 23:31:12) (NTS)` |
| `swoole` | `6.3.2` |
| `nginx` | `nginx version: nginx/1.28.3 (Ubuntu)` |
| `frankenphp` | `FrankenPHP v1.14.2 PHP 8.6.1 Caddy v2.11.9 h1:bhZtcRKQOq0fuLvEgCdPYvUxXyGn9kzjG4lh2332DTE=` |
| `roadrunner` | `rr version 3.5.0 (build time: 2026-12-15T16:41:22+0000, go1.27.5), OS: linux, arch: amd64` |
| `composer` | `Composer version 2.11.4 2026-12-09 16:36:26` |
| `laravel_cli` | `Laravel CLI 0.5.5` |
| `go` | `go version go1.26.8 linux/amd64` |
| `rustc` | `rustc 1.100.1 (20ddd0171 2026-11-25)` |
| `cargo` | `cargo 1.100.1 (3acc79c0c 2026-11-05)` |
| `node` | `v22.22.1` |
| `npm` | `9.2.0` |
| `python` | `Python 3.14.4` |
| `locust` | `locust 2.48.0 from /opt/venv/lib/python3.14/site-packages/locust (Python 3.14.4)` |

## Framework & Key Package Versions

| Framework | Runtime | ORM | Packages |
| --- | --- | --- | --- |
| `laravel-php` | PHP-FPM + Nginx | Eloquent | `laravel/framework@v13.48.0` |
| `laravel-octane-frankenphp` | FrankenPHP | Eloquent | `laravel/framework@v13.48.0`, `laravel/octane@v2.28.0` |
| `laravel-octane-swoole` | Swoole | Eloquent | `laravel/framework@v13.48.0`, `laravel/octane@v2.28.0` |
| `laravel-octane-roadrunner` | RoadRunner | Eloquent | `laravel/framework@v13.48.0`, `laravel/octane@v2.28.0`, `spiral/roadrunner-cli@3.1.1`, `spiral/roadrunner-http@v4.2.3` |
| `laravel-go` | Go net/http | Laravel Go Models | `github.com/cenkalti/backoff/v5@v5.0.3`, `github.com/cespare/xxhash/v2@v2.3.0`, `github.com/gabriel-vasile/mimetype@v1.4.16`, `github.com/gertd/go-pluralize@v0.2.1`, `github.com/go-logr/logr@v1.4.4`, `github.com/go-logr/stdr@v1.2.2`, `github.com/google/go-cmp@v0.7.0`, `github.com/google/uuid@v1.6.0`, `github.com/grpc-ecosystem/grpc-gateway/v2@v2.30.0`, `github.com/jackc/pgpassfile@v1.0.0`, `github.com/jackc/pgservicefile@v0.0.0-20240606120523-5a60cdf6a761`, `github.com/jackc/pgx/v5@v5.12.0`, `github.com/jackc/puddle/v2@v2.2.3`, `github.com/joho/godotenv@v1.5.1`, `github.com/redis/go-redis/v9@v9.23.0`, `github.com/rs/cors@v1.11.1` |
| `laravel-rust` | Tokio + Axum | Laravel Rust Models | `axum@0.8.9`, `bcrypt@0.19.3`, `laravel-rust@0.4.0`, `laravel-rust-cache@0.4.0`, `laravel-rust-client@0.4.0`, `laravel-rust-console@0.4.0`, `laravel-rust-core@0.4.0`, `laravel-rust-database@0.4.0`, `laravel-rust-database-macros@0.4.0`, `laravel-rust-events@0.4.0`, `laravel-rust-feature@0.4.0`, `laravel-rust-http@0.4.0`, `laravel-rust-http-macros@0.4.0`, `laravel-rust-macro-support@0.4.0`, `laravel-rust-macros@0.4.0`, `laravel-rust-model-macros@0.4.0`, `laravel-rust-notifications@0.4.0`, `laravel-rust-queue@0.4.0`, `laravel-rust-queue-macros@0.4.0`, `laravel-rust-redis@0.4.0`, `laravel-rust-schedule@0.4.0`, `laravel-rust-search@0.4.0`, `laravel-rust-validation-macros@0.4.0`, `laravel-rust-workflow@0.4.0`, `laravel-vite-rust@0.1.1`, `serde@1.0.230`, `serde_json@1.0.157`, `tokio@1.54.2` |
| `nestjs` | Node.js | TypeORM | `@nestjs/core@11.2.14`, `@nestjs/common@11.2.14`, `@nestjs/platform-express@11.2.14`, `@nestjs/typeorm@11.0.3`, `typeorm@0.3.31`, `pg@8.23.1`, `bcryptjs@3.0.3`, `jsonwebtoken@9.0.3` |
| `express` | Node.js | Prisma | `express@5.3.0`, `@prisma/client@6.19.3`, `prisma@6.19.3`, `bcryptjs@3.0.3`, `jsonwebtoken@9.0.3` |
| `fastapi` | Uvicorn (async) | SQLAlchemy 2.0 | `fastapi@0.168.3`, `uvicorn@0.58.0`, `SQLAlchemy@2.1.10`, `asyncpg@0.32.0`, `psycopg@3.3.10`, `alembic@1.20.1`, `bcrypt@5.1.0`, `PyJWT@2.15.1`, `pydantic@2.14.4` |

## Use Cases 3 & 4: Migrations & Seeding (1M rows × 5 tables = 5M financial rows)

| Framework | Migrate (s) | Seed (s) | Rows/table verified |
| --- | ---: | ---: | --- |
| Laravel PHP (FPM + Nginx) | 0.33 | 45.48 | ✅ `1,000,000` |
| Laravel Octane (FrankenPHP) | 0.34 | 45.09 | ✅ `1,000,000` |
| Laravel Octane (Swoole) | 0.34 | 45.05 | ✅ `1,000,000` |
| Laravel Octane (RoadRunner) | 0.34 | 44.87 | ✅ `1,000,000` |
| Laravel Go | 0.03 | 44.27 | ✅ `1,000,000` |
| Laravel Rust | 0.07 | 44.12 | ✅ `1,000,000` |
| NestJS (TypeORM) | 0.29 | 44.83 | ✅ `1,000,000` |
| Express (Prisma) | 1.10 | 45.20 | ✅ `1,000,000` |
| FastAPI (SQLAlchemy) | 0.37 | 45.01 | ✅ `1,000,000` |

## Scenario: `hello`

| Framework | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Err % | Idle RAM (MB) | Avg RAM (MB) | Peak RAM (MB) | Avg CPU % | Peak CPU % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Laravel Go | 10182.57 | 1.20 | 1.00 | 2.00 | 2.00 | 0.00 | 45.9 | 47.3 | 48.2 | 37.2 | 43.9 |
| Laravel Rust | 10086.90 | 1.18 | 1.00 | 2.00 | 2.00 | 0.00 | 44.8 | 43.6 | 46.8 | 13.9 | 20.0 |
| FastAPI (SQLAlchemy) | 9808.37 | 1.48 | 2.00 | 2.00 | 2.00 | 0.00 | 398.4 | 398.5 | 398.5 | 81.2 | 99.7 |
| Express (Prisma) | 8372.69 | 2.03 | 2.00 | 4.00 | 6.00 | 0.00 | 102.4 | 160.5 | 166.1 | 98.7 | 135.6 |
| Laravel Octane (FrankenPHP) | 7923.99 | 2.24 | 2.00 | 3.00 | 3.00 | 0.00 | 323.9 | 330.4 | 332.1 | 471.2 | 494.7 |
| Laravel Octane (Swoole) | 6487.19 | 2.90 | 3.00 | 3.00 | 4.00 | 0.00 | 1113.7 | 1122.4 | 1141.0 | 142.2 | 411.7 |
| NestJS (TypeORM) | 6167.48 | 3.02 | 2.00 | 6.00 | 8.00 | 0.00 | 116.4 | 195.1 | 207.4 | 89.8 | 107.7 |
| Laravel PHP (FPM + Nginx) | 3596.75 | 5.06 | 5.00 | 6.00 | 7.00 | 0.00 | 506.7 | 769.9 | 770.8 | 1279.7 | 1426.7 |
| Laravel Octane (RoadRunner) | 3354.83 | 5.64 | 3.00 | 10.00 | 40.00 | 0.00 | 539.2 | 493.4 | 547.6 | 263.3 | 449.1 |

## Scenario: `login`

| Framework | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Err % | Idle RAM (MB) | Avg RAM (MB) | Peak RAM (MB) | Avg CPU % | Peak CPU % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Laravel Rust | 303.91 | 50.84 | 50.00 | 54.00 | 57.00 | 0.00 | 44.8 | 46.3 | 46.7 | 1463.8 | 1579.7 |
| Laravel PHP (FPM + Nginx) | 264.82 | 58.31 | 58.00 | 63.00 | 67.00 | 0.00 | 506.7 | 874.0 | 874.8 | 1306.8 | 1434.1 |
| Laravel Octane (Swoole) | 99.18 | 155.15 | 160.00 | 160.00 | 160.00 | 0.00 | 1113.7 | 1178.4 | 1179.8 | 387.3 | 408.0 |
| Laravel Octane (RoadRunner) | 95.82 | 160.54 | 160.00 | 180.00 | 240.00 | 0.00 | 539.2 | 552.6 | 555.7 | 382.9 | 410.1 |
| Laravel Octane (FrankenPHP) | 90.77 | 169.57 | 180.00 | 180.00 | 180.00 | 0.00 | 323.9 | 331.2 | 331.9 | 391.7 | 403.1 |
| Laravel Go | 88.53 | 173.72 | 170.00 | 230.00 | 250.00 | 0.00 | 45.9 | 49.1 | 50.4 | 389.9 | 403.0 |
| FastAPI (SQLAlchemy) | 85.39 | 179.60 | 140.00 | 330.00 | 420.00 | 0.00 | 398.4 | 406.1 | 406.7 | 390.2 | 402.0 |
| Express (Prisma) | 18.31 | 824.91 | 820.00 | 1300.00 | 1900.00 | 0.00 | 102.4 | 153.6 | 166.2 | 98.5 | 103.7 |
| NestJS (TypeORM) | 18.24 | 819.30 | 710.00 | 1400.00 | 3800.00 | 0.00 | 116.4 | 183.7 | 206.7 | 98.6 | 115.6 |

## Scenario: `simple`

| Framework | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Err % | Idle RAM (MB) | Avg RAM (MB) | Peak RAM (MB) | Avg CPU % | Peak CPU % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Laravel Rust | 7344.27 | 2.11 | 2.00 | 3.00 | 3.00 | 0.00 | 44.8 | 50.2 | 50.9 | 220.2 | 259.2 |
| Laravel Go | 7101.22 | 2.07 | 2.00 | 3.00 | 4.00 | 0.00 | 45.9 | 52.5 | 53.9 | 304.0 | 347.1 |
| FastAPI (SQLAlchemy) | 1281.82 | 14.90 | 15.00 | 21.00 | 24.00 | 0.00 | 398.4 | 421.3 | 424.0 | 380.6 | 401.6 |
| Express (Prisma) | 914.61 | 20.89 | 21.00 | 25.00 | 27.00 | 0.00 | 102.4 | 186.6 | 196.3 | 252.5 | 302.7 |
| NestJS (TypeORM) | 729.48 | 26.19 | 27.00 | 29.00 | 31.00 | 0.00 | 116.4 | 193.3 | 211.4 | 102.2 | 159.4 |
| Laravel Octane (RoadRunner) | 705.53 | 27.01 | 25.00 | 43.00 | 49.00 | 0.00 | 539.2 | 545.9 | 560.3 | 326.9 | 386.3 |
| Laravel Octane (Swoole) | 654.30 | 29.20 | 30.00 | 32.00 | 35.00 | 0.00 | 1113.7 | 1178.2 | 1188.9 | 325.0 | 379.8 |
| Laravel PHP (FPM + Nginx) | 602.19 | 31.50 | 29.00 | 47.00 | 50.00 | 0.00 | 506.7 | 883.4 | 883.9 | 964.0 | 1048.6 |
| Laravel Octane (FrankenPHP) | 595.04 | 32.11 | 33.00 | 36.00 | 37.00 | 0.00 | 323.9 | 435.0 | 529.7 | 438.7 | 458.8 |

## Scenario: `paginated`

| Framework | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Err % | Idle RAM (MB) | Avg RAM (MB) | Peak RAM (MB) | Avg CPU % | Peak CPU % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Laravel Go | 6042.11 | 2.71 | 3.00 | 4.00 | 5.00 | 0.00 | 45.9 | 59.4 | 60.9 | 308.0 | 335.0 |
| Laravel Rust | 5676.74 | 2.94 | 3.00 | 4.00 | 5.00 | 0.00 | 44.8 | 56.4 | 57.9 | 308.9 | 338.8 |
| FastAPI (SQLAlchemy) | 1025.59 | 18.62 | 16.00 | 38.00 | 42.00 | 0.00 | 398.4 | 429.4 | 430.2 | 361.2 | 389.7 |
| Express (Prisma) | 786.39 | 24.30 | 23.00 | 36.00 | 39.00 | 0.00 | 102.4 | 196.3 | 196.5 | 245.6 | 287.0 |
| NestJS (TypeORM) | 624.78 | 30.58 | 32.00 | 34.00 | 37.00 | 0.00 | 116.4 | 213.6 | 215.1 | 95.0 | 131.5 |
| Laravel Octane (RoadRunner) | 614.24 | 31.10 | 30.00 | 40.00 | 46.00 | 0.00 | 539.2 | 550.8 | 558.0 | 325.6 | 378.2 |
| Laravel PHP (FPM + Nginx) | 560.57 | 33.79 | 31.00 | 50.00 | 53.00 | 0.00 | 506.7 | 884.2 | 884.4 | 992.4 | 1080.8 |
| Laravel Octane (Swoole) | 537.38 | 35.54 | 36.00 | 38.00 | 42.00 | 0.00 | 1113.7 | 1184.5 | 1188.3 | 327.4 | 371.7 |
| Laravel Octane (FrankenPHP) | 490.39 | 38.94 | 40.00 | 43.00 | 45.00 | 0.00 | 323.9 | 549.5 | 565.3 | 425.9 | 446.7 |

## Scenario: `complex`

| Framework | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Err % | Idle RAM (MB) | Avg RAM (MB) | Peak RAM (MB) | Avg CPU % | Peak CPU % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Laravel Rust | 16.87 | 575.54 | 590.00 | 900.00 | 1100.00 | 0.00 | 44.8 | 55.9 | 56.2 | 0.7 | 4.0 |
| Laravel Go | 15.37 | 634.93 | 620.00 | 1300.00 | 1300.00 | 0.00 | 45.9 | 57.6 | 59.5 | 1.0 | 8.0 |
| Express (Prisma) | 15.20 | 643.56 | 630.00 | 1000.00 | 1200.00 | 0.00 | 102.4 | 176.5 | 196.6 | 3.0 | 11.9 |
| NestJS (TypeORM) | 14.02 | 700.69 | 650.00 | 1100.00 | 1200.00 | 0.00 | 116.4 | 214.8 | 215.1 | 2.9 | 15.9 |
| FastAPI (SQLAlchemy) | 13.34 | 730.29 | 600.00 | 1300.00 | 1374.00 | 0.00 | 398.4 | 430.8 | 430.8 | 5.4 | 15.7 |
| Laravel PHP (FPM + Nginx) | 12.76 | 766.69 | 650.00 | 1400.00 | 1400.00 | 0.00 | 506.7 | 891.9 | 892.1 | 14.0 | 31.3 |
| Laravel Octane (RoadRunner) | 11.08 | 874.96 | 870.00 | 1100.00 | 1270.00 | 0.00 | 539.2 | 558.5 | 562.3 | 5.0 | 43.7 |
| Laravel Octane (FrankenPHP) | 10.67 | 898.48 | 890.00 | 1100.00 | 1200.00 | 0.00 | 323.9 | 565.4 | 565.7 | 3.8 | 8.0 |
| Laravel Octane (Swoole) | 10.55 | 918.59 | 850.00 | 1400.00 | 1500.00 | 0.00 | 1113.7 | 1168.6 | 1189.4 | 2.8 | 7.8 |

## Scenario: `csv`

| Framework | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Err % | Idle RAM (MB) | Avg RAM (MB) | Peak RAM (MB) | Avg CPU % | Peak CPU % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Laravel Go | 58.58 | 68.07 | 63.00 | 95.00 | 99.00 | 0.00 | 45.9 | 77.2 | 87.2 | 153.7 | 171.5 |
| Laravel Rust | 56.51 | 70.66 | 66.00 | 96.00 | 110.00 | 0.00 | 44.8 | 126.7 | 163.1 | 72.7 | 83.7 |
| Laravel Octane (FrankenPHP) | 52.17 | 76.38 | 72.00 | 100.00 | 110.00 | 0.00 | 323.9 | 761.1 | 898.3 | 118.9 | 135.5 |
| Laravel Octane (RoadRunner) | 51.13 | 78.00 | 72.00 | 100.00 | 140.00 | 0.00 | 539.2 | 596.0 | 615.5 | 111.7 | 143.0 |
| Laravel PHP (FPM + Nginx) | 47.67 | 83.43 | 79.00 | 110.00 | 120.00 | 0.00 | 506.7 | 900.2 | 905.4 | 123.2 | 156.0 |
| FastAPI (SQLAlchemy) | 46.46 | 85.65 | 82.00 | 110.00 | 120.00 | 0.00 | 398.4 | 473.0 | 476.9 | 183.6 | 213.9 |
| Laravel Octane (Swoole) | 45.40 | 87.69 | 83.00 | 110.00 | 130.00 | 0.00 | 1113.7 | 1201.0 | 1213.9 | 217.4 | 260.8 |
| NestJS (TypeORM) | 28.69 | 138.33 | 140.00 | 190.00 | 210.00 | 0.00 | 116.4 | 270.9 | 278.6 | 110.6 | 131.5 |
| Express (Prisma) | 5.56 | 700.96 | 710.00 | 970.00 | 1000.00 | 0.00 | 102.4 | 975.8 | 1169.9 | 220.0 | 398.7 |
