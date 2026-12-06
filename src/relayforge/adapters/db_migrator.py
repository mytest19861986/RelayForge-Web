"""Apply the ordered PostgreSQL contracts from a repository checkout."""

import argparse
import hashlib
import os
from pathlib import Path

import psycopg

VERSION = "0001_initial_web_saas_v2"
CONTRACTS_DIR = Path(
    os.environ.get(
        "RF_CONTRACTS_DIR",
        Path(__file__).resolve().parents[3] / "RelayForge_Architecture/contracts",
    )
)


class MigrationChecksumMismatchError(RuntimeError):
    """The migration ledger and expected baseline checksum disagree."""


M1_VERSION = "0002_m1_auth_and_shredding_functions"
M2_VERSION = "0003_m2_webhook_lookup_and_export_claim"
M3_VERSION = "0004_m3_publication_immutability_and_outbox"
M4_VERSION = "0005_m4_ai_studio_and_style_immutability"
M5_VERSION = "0006_m5_media_podcast_and_auto_routes"
M6_VERSION = "0007_m6_ops_and_backups"
M8_VERSION = "0008_m8_ui_operator_support"
M9_VERSION = "0009_m9_messenger_consents"
M9_OP_VERSION = "0010_m9_operator_sessions_and_grants"
M9_TICKETS_VERSION = "0011_m9_support_tickets"
M9_ORDERS_VERSION = "0012_m9_shop_orders"
MIGRATIONS = (
    (VERSION, CONTRACTS_DIR / "database_schema.sql"),
    (M1_VERSION, CONTRACTS_DIR.parents[1] / "migrations" / f"{M1_VERSION}.sql"),
    (M2_VERSION, CONTRACTS_DIR.parents[1] / "migrations" / f"{M2_VERSION}.sql"),
    (M3_VERSION, CONTRACTS_DIR.parents[1] / "migrations" / f"{M3_VERSION}.sql"),
    (M4_VERSION, CONTRACTS_DIR.parents[1] / "migrations" / f"{M4_VERSION}.sql"),
    (M5_VERSION, CONTRACTS_DIR.parents[1] / "migrations" / f"{M5_VERSION}.sql"),
    (M6_VERSION, CONTRACTS_DIR.parents[1] / "migrations" / f"{M6_VERSION}.sql"),
    (M8_VERSION, CONTRACTS_DIR.parents[1] / "migrations" / f"{M8_VERSION}.sql"),
    (M9_VERSION, CONTRACTS_DIR.parents[1] / "migrations" / f"{M9_VERSION}.sql"),
    (M9_OP_VERSION, CONTRACTS_DIR.parents[1] / "migrations" / f"{M9_OP_VERSION}.sql"),
    (M9_TICKETS_VERSION, CONTRACTS_DIR.parents[1] / "migrations" / f"{M9_TICKETS_VERSION}.sql"),
    (M9_ORDERS_VERSION, CONTRACTS_DIR.parents[1] / "migrations" / f"{M9_ORDERS_VERSION}.sql"),
)


def apply_baseline_schema(dsn: str, *, expected_checksum: str | None = None) -> str:
    applied = False
    with psycopg.connect(dsn, autocommit=True, prepare_threshold=None) as conn, conn.transaction():
        if conn.info.server_version // 10000 != 16:
            raise RuntimeError("PostgreSQL 16 is required")

        conn.execute("SELECT pg_catalog.pg_advisory_xact_lock(1380338992)")
        ledger_exists = conn.execute(
            "SELECT pg_catalog.to_regclass('app.schema_migrations') IS NOT NULL"
        ).fetchone()[0]
        conn.execute("SET LOCAL app.migration_mode = 'on'")
        for version, path in MIGRATIONS:
            source = path.read_text(encoding="utf-8")
            checksum = hashlib.sha256(source.encode("utf-8")).hexdigest()
            if version == VERSION and expected_checksum not in {None, checksum}:
                raise MigrationChecksumMismatchError("Expected checksum differs from baseline SQL")

            if ledger_exists:
                conn.execute("SET LOCAL ROLE relayforge_migrator")
                row = conn.execute(
                    "SELECT checksum_sha256 FROM app.schema_migrations WHERE version = %s",
                    (version,),
                ).fetchone()
                conn.execute("RESET ROLE")
                if row:
                    if row[0] != checksum:
                        raise MigrationChecksumMismatchError(f"Different ledger entry: {version}")
                    continue
                if version == VERSION:
                    raise MigrationChecksumMismatchError(f"Missing ledger entry: {version}")

            conn.execute(source, prepare=False)
            conn.execute("SET LOCAL ROLE relayforge_migrator")
            conn.execute(
                "INSERT INTO app.schema_migrations (version, checksum_sha256) VALUES (%s, %s)",
                (version, checksum),
            )
            conn.execute("RESET ROLE")
            applied = ledger_exists = True
    return "APPLIED" if applied else "ALREADY_APPLIED"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dsn", default=os.environ.get("DATABASE_ADMIN_URL"))
    args = parser.parse_args()
    if not args.dsn:
        parser.error("set DATABASE_ADMIN_URL or pass --dsn")
    print(apply_baseline_schema(args.dsn))


if __name__ == "__main__":
    main()
