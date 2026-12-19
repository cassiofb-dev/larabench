import json
import os
import platform
import re
import subprocess
from pathlib import Path

ROOT = Path("/larabench")


def _cmd(args: list[str], cwd: str | None = None) -> str:
    try:
        out = subprocess.check_output(
            args,
            cwd=cwd,
            stderr=subprocess.STDOUT,
            text=True,
            timeout=15,
        )
        return out.strip().splitlines()[0].strip() if out.strip() else "unknown"
    except Exception:
        return "unavailable"


def _os_release() -> dict[str, str]:
    info: dict[str, str] = {}
    p = Path("/etc/os-release")
    if p.exists():
        for line in p.read_text().splitlines():
            if "=" in line:
                k, v = line.split("=", 1)
                info[k] = v.strip('"')
    return info


def _composer_versions(fw_dir: Path, names: list[str]) -> dict[str, str]:
    lock = fw_dir / "composer.lock"
    if not lock.exists():
        return {}
    data = json.loads(lock.read_text())
    found: dict[str, str] = {}
    for pkg in data.get("packages", []):
        if pkg.get("name") in names:
            found[pkg["name"]] = pkg.get("version", "unknown")
    return found


def _npm_versions(fw_dir: Path, names: list[str]) -> dict[str, str]:
    lock = fw_dir / "package-lock.json"
    if not lock.exists():
        pkg_json = fw_dir / "package.json"
        if pkg_json.exists():
            deps = json.loads(pkg_json.read_text()).get("dependencies", {})
            return {n: deps[n] for n in names if n in deps}
        return {}
    data = json.loads(lock.read_text())
    packages = data.get("packages", {})
    found: dict[str, str] = {}
    for n in names:
        entry = packages.get(f"node_modules/{n}")
        if entry and "version" in entry:
            found[n] = entry["version"]
    return found


def _go_mod_versions(fw_dir: Path) -> dict[str, str]:
    go_mod = fw_dir / "go.mod"
    if not go_mod.exists():
        return {}
    found: dict[str, str] = {}
    for line in go_mod.read_text().splitlines():
        m = re.match(r"^\s*(go\.laravel\.com/\S+|github\.com/\S+)\s+(v\S+)", line)
        if m:
            found[m.group(1)] = m.group(2)
    return found


def _cargo_lock_versions(fw_dir: Path) -> dict[str, str]:
    lock = fw_dir / "Cargo.lock"
    if not lock.exists():
        return {}
    found: dict[str, str] = {}
    cur_name = None
    for line in lock.read_text().splitlines():
        line = line.strip()
        if line == "[[package]]":
            cur_name = None
        elif line.startswith('name = "'):
            cur_name = line.split('"')[1]
        elif cur_name and line.startswith('version = "'):
            if cur_name.startswith("laravel") or cur_name in (
                "axum",
                "tokio",
                "sqlx",
                "serde",
                "serde_json",
                "bcrypt",
                "jsonwebtoken",
            ):
                found[cur_name] = line.split('"')[1]
    return found


def _pip_versions(names: list[str]) -> dict[str, str]:
    try:
        out = subprocess.check_output(
            ["pip", "list", "--format=json"], text=True, timeout=15
        )
        pkgs = {p["name"].lower(): p["version"] for p in json.loads(out)}
        return {n: pkgs[n.lower()] for n in names if n.lower() in pkgs}
    except Exception:
        return {}


def collect_versions() -> dict:
    os_rel = _os_release()
    try:
        import psutil

        mem_gb = round(psutil.virtual_memory().total / (1024**3), 2)
    except Exception:
        mem_gb = 0.0

    software = {
        "ubuntu": os_rel.get("PRETTY_NAME", "unknown"),
        "ubuntu_codename": os_rel.get("VERSION_CODENAME", "unknown"),
        "ubuntu_version_id": os_rel.get("VERSION_ID", "unknown"),
        "kernel": platform.release(),
        "arch": platform.machine(),
        "cpu_count": os.cpu_count(),
        "memory_gb": mem_gb,
        "postgresql": _cmd(["psql", "--version"]),
        "php": _cmd(["php", "-v"]),
        "swoole": _cmd(["php", "-r", "echo phpversion('swoole') ?: 'unavailable';"]),
        "nginx": _cmd(["nginx", "-v"]),
        "frankenphp": _cmd(["frankenphp", "version"]),
        "roadrunner": _cmd(["rr", "--version"]),
        "composer": _cmd(["composer", "--version"]),
        "laravel_cli": _cmd(["laravel", "--version"]),
        "go": _cmd(["go", "version"]),
        "rustc": _cmd(["rustc", "--version"]),
        "cargo": _cmd(["cargo", "--version"]),
        "node": _cmd(["node", "--version"]),
        "npm": _cmd(["npm", "--version"]),
        "python": _cmd(["python3", "--version"]),
        "locust": _cmd(["locust", "--version"]),
    }

    fw_root = ROOT / "frameworks"
    laravel_pkgs = ["laravel/framework", "laravel/octane", "spiral/roadrunner-http", "spiral/roadrunner-cli"]
    frameworks = {
        "laravel-php": {
            "runtime": "PHP-FPM + Nginx",
            "orm": "Eloquent",
            "packages": _composer_versions(fw_root / "laravel-php", laravel_pkgs),
        },
        "laravel-octane-frankenphp": {
            "runtime": "FrankenPHP",
            "orm": "Eloquent",
            "packages": _composer_versions(fw_root / "laravel-octane-frankenphp", laravel_pkgs),
        },
        "laravel-octane-swoole": {
            "runtime": "Swoole",
            "orm": "Eloquent",
            "packages": _composer_versions(fw_root / "laravel-octane-swoole", laravel_pkgs),
        },
        "laravel-octane-roadrunner": {
            "runtime": "RoadRunner",
            "orm": "Eloquent",
            "packages": _composer_versions(fw_root / "laravel-octane-roadrunner", laravel_pkgs),
        },
        "laravel-go": {
            "runtime": "Go net/http",
            "orm": "Laravel Go Models",
            "packages": _go_mod_versions(fw_root / "laravel-go"),
        },
        "laravel-rust": {
            "runtime": "Tokio + Axum",
            "orm": "Laravel Rust Models",
            "packages": _cargo_lock_versions(fw_root / "laravel-rust"),
        },
        "nestjs": {
            "runtime": "Node.js",
            "orm": "TypeORM",
            "packages": _npm_versions(
                fw_root / "nestjs",
                ["@nestjs/core", "@nestjs/common", "@nestjs/platform-express", "@nestjs/typeorm", "typeorm", "pg", "bcryptjs", "jsonwebtoken"],
            ),
        },
        "express": {
            "runtime": "Node.js",
            "orm": "Prisma",
            "packages": _npm_versions(
                fw_root / "express",
                ["express", "@prisma/client", "prisma", "bcryptjs", "jsonwebtoken"],
            ),
        },
        "fastapi": {
            "runtime": "Uvicorn (async)",
            "orm": "SQLAlchemy 2.0",
            "packages": _pip_versions(
                ["fastapi", "uvicorn", "SQLAlchemy", "asyncpg", "psycopg", "alembic", "bcrypt", "PyJWT", "pydantic"]
            ),
        },
    }

    return {"software": software, "frameworks": frameworks}


if __name__ == "__main__":
    print(json.dumps(collect_versions(), indent=2))
