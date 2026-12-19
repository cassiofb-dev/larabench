# syntax=docker/dockerfile:1.7
FROM ubuntu:resolute AS base

ENV DEBIAN_FRONTEND=noninteractive \
    TZ=UTC \
    LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    PATH="/root/.laravel/bin:/root/.cargo/bin:/usr/local/go/bin:/opt/venv/bin:${PATH}" \
    CARGO_HOME="/root/.cargo" \
    RUSTUP_HOME="/root/.rustup" \
    COMPOSER_ALLOW_SUPERUSER=1 \
    COMPOSER_NO_INTERACTION=1 \
    GOTOOLCHAIN=auto

# 1. Core system packages, PostgreSQL 18, Nginx, Go, Node.js, Python 3.14, build tools
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    wget \
    git \
    unzip \
    tar \
    jq \
    procps \
    build-essential \
    pkg-config \
    libssl-dev \
    libpq-dev \
    libcurl4-openssl-dev \
    zlib1g-dev \
    libbrotli-dev \
    libc-ares-dev \
    libzip-dev \
    libicu-dev \
    libonig-dev \
    libxml2-dev \
    libsqlite3-dev \
    libpng-dev \
    libjpeg-dev \
    libfreetype6-dev \
    postgresql \
    postgresql-client \
    nginx \
    golang-go \
    nodejs \
    npm \
    python3 \
    python3-dev \
    python3-venv \
    python3-pip \
    php-cli \
    php-fpm \
    php-dev \
    php-pear \
    php-pgsql \
    php-sqlite3 \
    php-mbstring \
    php-xml \
    php-curl \
    php-zip \
    php-bcmath \
    php-intl \
    php-gd \
    && rm -rf /var/lib/apt/lists/*

# 2. PHP OPcache tuning + Swoole extension (PHP 8.5 compatible)
RUN printf "\n" | pecl install swoole \
    && echo "extension=swoole.so" > /etc/php/$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')/cli/conf.d/20-swoole.ini \
    && PHP_VER="$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')" \
    && cat > /etc/php/${PHP_VER}/cli/conf.d/99-larabench.ini <<'EOF'
memory_limit = 1G
opcache.enable = 1
opcache.enable_cli = 1
opcache.jit = tracing
opcache.jit_buffer_size = 128M
opcache.validate_timestamps = 0
EOF
RUN PHP_VER="$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')" \
    && cat > /etc/php/${PHP_VER}/fpm/conf.d/99-larabench.ini <<'EOF'
memory_limit = 512M
opcache.enable = 1
opcache.memory_consumption = 256
opcache.interned_strings_buffer = 32
opcache.max_accelerated_files = 20000
opcache.validate_timestamps = 0
opcache.jit = tracing
opcache.jit_buffer_size = 128M
EOF
RUN rm -f /etc/php/*/fpm/pool.d/www.conf

# 3. Composer
RUN curl -sS https://getcomposer.org/installer | php -- --install-dir=/usr/local/bin --filename=composer

# 4. FrankenPHP & RoadRunner binaries (pinned versions for reproducibility)
ARG FRANKENPHP_VERSION=v1.14.2
ARG ROADRUNNER_VERSION=3.5.0
RUN curl -fsSL "https://github.com/php/frankenphp/releases/download/${FRANKENPHP_VERSION}/frankenphp-linux-x86_64" \
      -o /usr/local/bin/frankenphp \
    && chmod +x /usr/local/bin/frankenphp \
    && curl -fsSL "https://github.com/roadrunner-server/roadrunner/releases/download/v${ROADRUNNER_VERSION}/roadrunner-${ROADRUNNER_VERSION}-linux-amd64.tar.gz" \
      -o /tmp/rr.tar.gz \
    && tar -xzf /tmp/rr.tar.gz -C /tmp \
    && mv /tmp/roadrunner-${ROADRUNNER_VERSION}-linux-amd64/rr /usr/local/bin/rr \
    && chmod +x /usr/local/bin/rr \
    && rm -rf /tmp/rr.tar.gz /tmp/roadrunner-*

# 5. Rust stable via rustup (Laravel Rust requires >= 1.99)
RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain stable --profile minimal \
    && rustc --version && cargo --version

# 6. Laravel CLI (for Laravel PHP, Laravel Go, and Laravel Rust)
RUN curl -fsSL https://laravel.com/install.sh | sh \
    && laravel --version

# 7. Python venv with Locust, psutil, and FastAPI stack
RUN python3 -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir --upgrade pip \
    && /opt/venv/bin/pip install --no-cache-dir \
       "locust" \
       "psutil" \
       "fastapi" \
       "uvicorn[standard]" \
       "sqlalchemy[asyncio]>=2.0" \
       "asyncpg" \
       "psycopg[binary]" \
       "alembic" \
       "bcrypt" \
       "pyjwt" \
       "pydantic" \
       "httpx"

# 8. Sanity check all installed runtimes
RUN node --version && npm --version && go version && php -v && php --ri swoole | head -n 5 && frankenphp version && rr --version

WORKDIR /larabench
COPY docker/ /larabench/docker/
RUN chmod +x /larabench/docker/entrypoint.sh \
    && cp /larabench/docker/php-fpm-larabench.conf /etc/php/$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')/fpm/pool.d/larabench.conf

ENTRYPOINT ["/larabench/docker/entrypoint.sh"]

# ==============================================================================
# Final reproducible benchmark image containing all 9 frameworks + harness
# ==============================================================================
FROM base AS final

COPY frameworks/ /larabench/frameworks/
COPY benchmarks/ /larabench/benchmarks/
RUN mkdir -p /larabench/results/raw

# Install Laravel PHP + Octane dependencies
RUN set -e; \
    for app in laravel-php laravel-octane-frankenphp laravel-octane-swoole laravel-octane-roadrunner; do \
        cd "/larabench/frameworks/${app}"; \
        composer install --no-dev --optimize-autoloader --no-interaction --prefer-dist; \
        cp -n .env.example .env || true; \
        chmod -R 777 storage bootstrap/cache; \
    done; \
    ln -sf /usr/local/bin/frankenphp /larabench/frameworks/laravel-octane-frankenphp/frankenphp; \
    ln -sf /usr/local/bin/rr /larabench/frameworks/laravel-octane-roadrunner/rr

# Compile Laravel Go (uses GOTOOLCHAIN=auto to match go.mod)
RUN cd /larabench/frameworks/laravel-go \
    && mkdir -p bin \
    && go build -o bin/server .

# Compile Laravel Rust (release mode)
RUN cd /larabench/frameworks/laravel-rust \
    && cargo build --release \
    && rm -rf target/release/deps target/release/build target/release/incremental target/release/.fingerprint

# Install & build Express (Prisma) and NestJS (TypeORM)
RUN cd /larabench/frameworks/express \
    && npm ci \
    && npx prisma generate
RUN cd /larabench/frameworks/nestjs \
    && npm ci \
    && npm run build

WORKDIR /larabench
ENTRYPOINT ["/larabench/docker/entrypoint.sh"]
