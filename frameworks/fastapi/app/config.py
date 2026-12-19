import os


def _normalize_async_url(url: str) -> str:
    if url.startswith("postgres://"):
        return "postgresql+asyncpg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+asyncpg://" + url[len("postgresql://") :]
    return url


def _normalize_sync_url(url: str) -> str:
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    if url.startswith("postgresql+asyncpg://"):
        return "postgresql+psycopg://" + url[len("postgresql+asyncpg://") :]
    return url


RAW_DATABASE_URL = os.getenv(
    "DATABASE_URL", "postgresql://larabench:larabench@127.0.0.1:5432/larabench"
)
ASYNC_DATABASE_URL = _normalize_async_url(RAW_DATABASE_URL)
SYNC_DATABASE_URL = _normalize_sync_url(RAW_DATABASE_URL)
JWT_SECRET = os.getenv("JWT_SECRET", "larabench-benchmark-secret-key-change-in-prod")
PORT = int(os.getenv("PORT", "8000"))
DB_POOL_SIZE = int(os.getenv("DB_POOL_SIZE", "20"))
DB_MAX_OVERFLOW = int(os.getenv("DB_MAX_OVERFLOW", "20"))
