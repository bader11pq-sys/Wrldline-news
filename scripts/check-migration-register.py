#!/usr/bin/env python3
"""Fail when a migration file in the repository has no row in the database register.

The register is supabase_migrations.schema_migrations. A file that exists and has
no row means someone applied it by hand and never recorded it, which is how the
repository and the register drifted apart for months. Run this wherever the
connection string is available; it only reads.

Exit codes: 0 when every file version is registered, 1 when one is missing,
2 when the check could not run.
"""
import os
import sys
from pathlib import Path

from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
MIGRATIONS = ROOT / "supabase" / "migrations"


def file_versions() -> dict[str, str]:
    versions: dict[str, str] = {}
    for path in sorted(MIGRATIONS.glob("*.sql")):
        version = path.name.split("_", 1)[0]
        versions.setdefault(version, path.name)
    return versions


def registered(versions: list[str]) -> set[str]:
    import psycopg

    url = os.environ.get("DATABASE_URL", "")
    parsed = urlparse(url)
    if parsed.scheme not in ("postgres", "postgresql") or not parsed.hostname:
        raise SystemExit("DATABASE_URL must be a PostgreSQL connection URI")
    if parsed.hostname not in ("127.0.0.1", "localhost", "::1"):
        sslmode = (parsed.query or "").split("sslmode=")[-1].split("&")[0]
        if sslmode not in ("require", "verify-ca", "verify-full"):
            raise SystemExit("DATABASE_URL must require TLS")
    with psycopg.connect(url, connect_timeout=20) as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                "select version from supabase_migrations.schema_migrations where version = any(%s)",
                (versions,),
            )
            return {row[0] for row in cursor.fetchall()}


def main() -> int:
    files = file_versions()
    if not files:
        print("no migration files found", file=sys.stderr)
        return 2
    try:
        known = registered(list(files))
    except SystemExit as error:
        print(str(error), file=sys.stderr)
        return 2
    missing = sorted(version for version in files if version not in known)
    if missing:
        print(f"{len(missing)} migration file(s) have no register row:", file=sys.stderr)
        for version in missing:
            print(f"  {version}  {files[version]}", file=sys.stderr)
        print(
            "\nRecord them with: insert into supabase_migrations.schema_migrations "
            "(version, name) values ('<version>','<name>') on conflict (version) do nothing;",
            file=sys.stderr,
        )
        return 1
    print(f"register matches the repository: {len(files)} migration files, all recorded")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
