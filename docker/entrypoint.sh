#!/usr/bin/env bash
set -euo pipefail

export PATH="/root/.laravel/bin:/root/.cargo/bin:/usr/local/go/bin:/opt/venv/bin:${PATH}"

PG_VERSION="$(ls /etc/postgresql | sort -V | tail -n1)"
PG_CONF="/etc/postgresql/${PG_VERSION}/main/conf.d/99-larabench.conf"
PG_HBA="/etc/postgresql/${PG_VERSION}/main/pg_hba.conf"

# Copy tuned config
cp /larabench/docker/postgresql-larabench.conf "${PG_CONF}"

# Ensure TCP password auth works cleanly for local benchmarks
if ! grep -q "larabench" "${PG_HBA}"; then
    sed -i '1i local all postgres trust\nlocal all larabench trust\nhost all larabench 127.0.0.1/32 scram-sha-256\nhost all postgres 127.0.0.1/32 trust' "${PG_HBA}"
fi

# Start PostgreSQL
pg_ctlcluster "${PG_VERSION}" main start || pg_ctlcluster "${PG_VERSION}" main restart

# Wait for PostgreSQL readiness
until pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1; do
    sleep 0.5
done

# Ensure larabench superuser role and default DB exist
su - postgres -c "psql -v ON_ERROR_STOP=1" <<'SQL'
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'larabench') THEN
        CREATE ROLE larabench WITH LOGIN SUPERUSER PASSWORD 'larabench';
    END IF;
END
$$;
SELECT 'CREATE DATABASE larabench OWNER larabench'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'larabench')\gexec
SQL

if [ "$#" -gt 0 ]; then
    exec "$@"
fi

exec python3 /larabench/benchmarks/run.py
