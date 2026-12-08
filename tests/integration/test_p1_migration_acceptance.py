"""P1-M1 migration acceptance (T-008): fresh install through 0012_m9_shop_orders,
upgrade from 0008 (MIGRATIONS[:8]) applying 0009-0012, the 59-table FORCE RLS
catalog, preservation of synthetic tenant/user data, real-role access on the
new M9 tables (tickets/shop/grants), and apply_baseline_schema idempotency.

TEST_DATABASE_ADMIN_URL (default: postgresql://postgres:postgres@127.0.0.1:55432/postgres)
selects the admin DSN so the same code path runs in CI and in Docker."""

import os
import uuid
from contextlib import contextmanager

import psycopg
import pytest
from psycopg import sql
from psycopg.conninfo import make_conninfo

from relayforge.adapters import db_migrator
from relayforge.adapters.db_migrator import (
    M9_OP_VERSION,
    M9_ORDERS_VERSION,
    M9_TICKETS_VERSION,
    M9_VERSION,
    apply_baseline_schema,
)

DEFAULT_DSN = "postgresql://postgres:postgres@127.0.0.1:55432/postgres"
M8_LEDGER_SIZE = 8  # MIGRATIONS[:8] = baseline 0001 + migrations 0002..0008
M9_UPGRADE_VERSIONS = (M9_VERSION, M9_OP_VERSION, M9_TICKETS_VERSION, M9_ORDERS_VERSION)
FULL_LEDGER = [version for version, _ in db_migrator.MIGRATIONS]
LEDGER_AT_0008 = FULL_LEDGER[:M8_LEDGER_SIZE]
FORCE_RLS_TABLES = 59
NEW_TABLES = (
    "operator_sessions",
    "tenant_capability_grants",
    "support_tickets",
    "support_ticket_messages",
    "shop_products",
    "shop_orders",
    "shop_order_items",
    "shop_order_history",
)
ROLE_SELECT_ACCESS = {
    "relayforge_operator": NEW_TABLES,
    "relayforge_web": tuple(t for t in NEW_TABLES if t != "operator_sessions"),
}
TENANT_ID = uuid.uuid4()
USER_ID = uuid.uuid4()
TENANT_ROW = (TENANT_ID, "p1-migration-tenant", "P1 Migration Tenant", "ACTIVE", 1)
USER_ROW = (USER_ID, "p1-migration-owner@example.ir", "P1 Migration Owner", False, True)
MEMBERSHIP_ROW = (TENANT_ID, USER_ID, "OWNER", True)
SYNTHETIC_PASSWORD_HASH = "p1-migration-synthetic-argon2id-placeholder"


@pytest.fixture(scope="module")
def admin_dsn():
    dsn = os.environ.get("TEST_DATABASE_ADMIN_URL", DEFAULT_DSN)
    if not dsn and not os.environ.get("CI"):
        pytest.skip("TEST_DATABASE_ADMIN_URL explicitly empty for unit-only mode")
    assert dsn, "CI requires a PostgreSQL test database"
    return dsn


@contextmanager
def disposable_database(admin_dsn, name):
    with psycopg.connect(admin_dsn, autocommit=True) as admin:
        assert admin.info.server_version // 10000 == 16, "PostgreSQL 16 required"
        drop = sql.SQL("DROP DATABASE IF EXISTS {}").format(sql.Identifier(name))
        admin.execute(drop)
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
        try:
            yield make_conninfo(admin_dsn, dbname=name)
        finally:
            admin.execute(drop)


def ledger_versions(conn):
    return [row[0] for row in conn.execute(
        "SELECT version FROM app.schema_migrations ORDER BY version"
    ).fetchall()]


def app_table_names(conn):
    return {row[0] for row in conn.execute("""
        SELECT c.relname
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'app' AND c.relkind = 'r'
    """).fetchall()}


def assert_force_rls(conn):
    rows = conn.execute("""
        SELECT c.relname, c.relrowsecurity AND c.relforcerowsecurity
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'app' AND c.relkind = 'r'
    """).fetchall()
    assert len(rows) == FORCE_RLS_TABLES, f"app table count: {len(rows)} != {FORCE_RLS_TABLES}"
    unenforced = sorted(name for name, enforced in rows if not enforced)
    assert not unenforced, f"tables missing relrowsecurity AND relforcerowsecurity: {unenforced}"


def seed_synthetic_tenant_and_user(dsn):
    with psycopg.connect(dsn) as conn:
        with conn.transaction():
            conn.execute(
                "INSERT INTO app.tenants (id, slug, display_name, status, active_dek_version)"
                " VALUES (%s, %s, %s, %s, %s)",
                TENANT_ROW,
            )
            conn.execute(
                "INSERT INTO app.users (id, email, display_name, password_hash_argon2id)"
                " VALUES (%s, %s, %s, %s)",
                (USER_ID, USER_ROW[1], USER_ROW[2], SYNTHETIC_PASSWORD_HASH),
            )
            conn.execute(
                "INSERT INTO app.tenant_memberships (id, tenant_id, user_id, role)"
                " VALUES (%s, %s, %s, 'OWNER')",
                (uuid.uuid4(), TENANT_ID, USER_ID),
            )


def assert_synthetic_rows_preserved(conn):
    tenant = conn.execute(
        "SELECT id, slug, display_name, status, active_dek_version"
        " FROM app.tenants WHERE id = %s",
        (TENANT_ID,),
    ).fetchone()
    user = conn.execute(
        "SELECT id, email, display_name, is_platform_operator, is_active"
        " FROM app.users WHERE id = %s",
        (USER_ID,),
    ).fetchone()
    membership = conn.execute(
        "SELECT tenant_id, user_id, role, is_active FROM app.tenant_memberships"
        " WHERE tenant_id = %s AND user_id = %s",
        (TENANT_ID, USER_ID),
    ).fetchone()
    counts = conn.execute(
        "SELECT (SELECT count(*) FROM app.tenants),"
        " (SELECT count(*) FROM app.users),"
        " (SELECT count(*) FROM app.tenant_memberships)"
    ).fetchone()
    assert tenant == TENANT_ROW, f"tenant row drifted: {tenant}"
    assert user == USER_ROW, f"user row drifted: {user}"
    assert membership == MEMBERSHIP_ROW, f"membership row drifted: {membership}"
    assert counts == (1, 1, 1), f"row counts drifted: {counts}"


def assert_role_select_access(dsn):
    with psycopg.connect(dsn, autocommit=True) as conn:
        for role, tables in ROLE_SELECT_ACCESS.items():
            for table in tables:
                assert conn.execute(
                    "SELECT pg_catalog.has_table_privilege(%s, %s, 'SELECT')",
                    (role, f"app.{table}"),
                ).fetchone()[0], f"{role} lacks SELECT privilege on app.{table}"
        assert not conn.execute(
            "SELECT pg_catalog.has_table_privilege(%s, %s, 'SELECT')",
            ("relayforge_web", "app.operator_sessions"),
        ).fetchone()[0], "relayforge_web must not read operator sessions"
        for role, tables in ROLE_SELECT_ACCESS.items():
            for table in tables:
                with conn.transaction():
                    conn.execute(
                        sql.SQL("SET LOCAL ROLE {}").format(sql.Identifier(role))
                    )
                    conn.execute(
                        sql.SQL("SELECT count(*) FROM {}.{}").format(
                            sql.Identifier("app"), sql.Identifier(table)
                        )
                    ).fetchone()


def test_fresh_install_reaches_0012_and_replays_as_already_applied(admin_dsn):
    with disposable_database(admin_dsn, "rf_test_p1_migration_fresh") as dsn:
        assert apply_baseline_schema(dsn) == "APPLIED"  # AC 008.1
        with psycopg.connect(dsn) as conn:
            versions = ledger_versions(conn)
            assert versions == FULL_LEDGER
            assert versions[-1] == M9_ORDERS_VERSION == "0012_m9_shop_orders"
            assert_force_rls(conn)  # AC 008.3
        assert_role_select_access(dsn)  # AC 008.5 on a fresh database
        assert apply_baseline_schema(dsn) == "ALREADY_APPLIED"  # AC 008.6
        with psycopg.connect(dsn) as conn:
            assert ledger_versions(conn) == FULL_LEDGER
            assert_force_rls(conn)


def test_upgrade_from_0008_applies_m9_and_preserves_synthetic_data(admin_dsn):
    with disposable_database(admin_dsn, "rf_test_p1_migration_upgrade") as dsn:
        with pytest.MonkeyPatch.context() as env:  # AC 008.2: stop at 0008
            env.setattr(db_migrator, "MIGRATIONS", db_migrator.MIGRATIONS[:M8_LEDGER_SIZE])
            assert apply_baseline_schema(dsn) == "APPLIED"
        with psycopg.connect(dsn) as conn:
            assert ledger_versions(conn) == LEDGER_AT_0008
            pre_upgrade_tables = app_table_names(conn)
        seed_synthetic_tenant_and_user(dsn)  # AC 008.4 data created on 0008
        assert apply_baseline_schema(dsn) == "APPLIED"  # AC 008.2: 0009..0012
        with psycopg.connect(dsn) as conn:
            versions = ledger_versions(conn)
            assert versions == FULL_LEDGER
            assert versions[M8_LEDGER_SIZE:] == list(M9_UPGRADE_VERSIONS)
            assert app_table_names(conn) - pre_upgrade_tables == set(NEW_TABLES)
            assert not pre_upgrade_tables & set(NEW_TABLES)
            assert_force_rls(conn)  # AC 008.3 on the upgraded database
            assert_synthetic_rows_preserved(conn)  # AC 008.4
        assert_role_select_access(dsn)  # AC 008.5 on the upgraded database
        assert apply_baseline_schema(dsn) == "ALREADY_APPLIED"  # AC 008.6
        with psycopg.connect(dsn) as conn:
            assert_synthetic_rows_preserved(conn)
