"""Integration tests for M9 Stage 2.3: HttpOnly operator session, 4 grants + audit, consent regression, and 0008->0009->0010 upgrade."""
import os
from types import SimpleNamespace
import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo
from django.test import Client

from relayforge.adapters import db_migrator
from test_m1_auth_rls_vault_and_shredding import OPERATOR, authorized, expect, login, provision, request


def test_operator_httponly_session_logout_csrf_and_bearer_compat(db):
    op = Client()

    # 1) Login via POST /operator/login sets HttpOnly Secure cookie
    r = request(op, "POST", "/operator/login", {"token": "synthetic-operator-token"}, REMOTE_ADDR="192.0.2.60")
    assert r.status_code == 200, r.content
    assert "__Host-rf_operator" in r.cookies
    assert r.cookies["__Host-rf_operator"]["httponly"] is True
    assert r.cookies["__Host-rf_operator"]["secure"] is True

    # 2) Operator cookie works on GET /operator/tenants
    op.cookies["__Host-rf_operator"] = r.cookies["__Host-rf_operator"].value
    assert request(op, "GET", "/operator/tenants").status_code == 200

    # 3) Mutating operator request with bad Origin rejected (403 CSRF)
    bad_origin = op.post(
        "/api/v1/operator/logout",
        secure=True,
        HTTP_HOST="testserver",
        HTTP_ORIGIN="https://evil.example",
    )
    assert bad_origin.status_code == 403

    # 4) Logout revokes session server-side -> subsequent GET returns 401
    assert request(op, "POST", "/operator/logout").status_code == 200
    # Even replaying the old cookie value is rejected server-side
    op.cookies["__Host-rf_operator"] = r.cookies["__Host-rf_operator"].value
    assert request(op, "GET", "/operator/tenants").status_code == 401

    # 5) Existing Bearer consumers still work (regression)
    bearer_client = Client()
    assert request(bearer_client, "GET", "/operator/tenants", **OPERATOR).status_code == 200


def test_four_independent_grants_audit_and_consent_regression(db, monkeypatch):
    from relayforge.web import destinations_m2

    calls = []
    def _wrap(cls):
        class _Fake(cls):
            def test_connection(self, token):
                calls.append("test_connection")
                return {"bot_username": "mock_bot", "connected": True}
            def test_publish(self, token, chat_id, compilation, *, explicit_user_confirmation=False):
                calls.append("test_publish")
                return SimpleNamespace(remote_message_id="mock-1")
        return _Fake

    for k, cls in list(destinations_m2.CONNECTORS.items()):
        monkeypatch.setitem(destinations_m2.CONNECTORS, k, _wrap(cls))

    t1 = provision("m9-grants-one")
    provision("m9-grants-two")
    s1 = login("m9-grants-one", REMOTE_ADDR="192.0.2.71")
    s2 = login("m9-grants-two", REMOTE_ADDR="192.0.2.72")
    ws1 = s1["default_workspace_id"]

    # Regular user cannot access operator API
    assert authorized(s1, "GET", "/operator/tenants").status_code == 401

    # Operator logs in via HttpOnly cookie
    op = Client()
    rl = request(op, "POST", "/operator/login", {"token": "synthetic-operator-token"}, REMOTE_ADDR="192.0.2.73")
    assert rl.status_code == 200
    op.cookies["__Host-rf_operator"] = rl.cookies["__Host-rf_operator"].value

    # Setup secret & destination for Account 1
    sec = expect(authorized(s1, "POST", f"/workspaces/{ws1}/security/secrets", {
        "secret_kind": "TELEGRAM_BOT_TOKEN", "label": "tg", "raw_secret": "123456:MOCK",
    }), 201)["id"]
    dest = expect(authorized(s1, "POST", f"/workspaces/{ws1}/destinations", {
        "platform": "TELEGRAM", "display_name": "d1", "canonical_chat_id": "@c1", "secret_id": sec,
    }), 201)["id"]

    # 1) Pre-consent: test-connection rejected (403) and 0 gateway calls
    assert authorized(s1, "POST", f"/workspaces/{ws1}/destinations/{dest}/test-connection", {}).status_code == 403
    assert len(calls) == 0

    # 2) Grant consent -> test-connection succeeds (200) and calls == 1
    expect(authorized(s1, "PUT", f"/workspaces/{ws1}/security/consents", {
        "provider_scope": "TELEGRAM_MESSENGER", "is_granted": True, "consent_version": "1.0",
    }), 200)
    assert authorized(s1, "POST", f"/workspaces/{ws1}/destinations/{dest}/test-connection", {}).status_code == 200
    assert len(calls) == 1

    # 3) Revoke allow_destination via operator (consent still True) -> 403 and 0 extra gateway calls!
    g_resp = request(op, "PUT", f"/operator/tenants/{t1}/grants", {
        "allow_source": False, "allow_destination": False, "allow_orders": True, "allow_notification": True,
    })
    assert g_resp.status_code == 200
    assert authorized(s1, "POST", f"/workspaces/{ws1}/destinations/{dest}/test-connection", {}).status_code == 403
    assert authorized(s1, "POST", f"/workspaces/{ws1}/sources", {
        "source_kind": "WEBHOOK_INBOUND", "webhook_platform": "telegram",
        "canonical_channel_id": "-1001234567890", "display_title": "s1",
    }).status_code == 403
    assert len(calls) == 1

    # 4) Verify audit event has actor, target, before & after
    with psycopg.connect(db) as con:
        row = con.execute(
            "SELECT details_safe_json FROM app.audit_events WHERE action_code = 'OPERATOR_GRANTS_UPDATED' AND target_id = %s",
            (str(t1),),
        ).fetchone()
        assert row is not None
        details = row[0]
        assert details["actor"] == "operator"
        assert details["before"]["allow_destination"] is True
        assert details["after"]["allow_destination"] is False
        assert details["after"]["allow_orders"] is True

    # 5) Re-enable allow_destination, then REVOKE consent -> 403 and 0 extra gateway calls!
    assert request(op, "PUT", f"/operator/tenants/{t1}/grants", {
        "allow_source": True, "allow_destination": True, "allow_orders": True, "allow_notification": True,
    }).status_code == 200
    expect(authorized(s1, "PUT", f"/workspaces/{ws1}/security/consents", {
        "provider_scope": "TELEGRAM_MESSENGER", "is_granted": False, "consent_version": "1.0",
    }), 200)
    assert authorized(s1, "POST", f"/workspaces/{ws1}/destinations/{dest}/test-connection", {}).status_code == 403
    assert len(calls) == 1

    # Account 2 remains isolated
    assert authorized(s2, "GET", f"/workspaces/{ws1}/destinations").status_code == 404


def test_migration_0009_and_0010_upgrade_from_0008(monkeypatch):
    admin_dsn = os.environ.get("TEST_DATABASE_ADMIN_URL", "postgresql://postgres:postgres@postgres:5432/postgres")
    dbname = "rf_test_upgrade_0008_to_0010"
    with psycopg.connect(admin_dsn, autocommit=True) as admin:
        admin.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(dbname)))
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(dbname)))
        try:
            dsn = make_conninfo(admin_dsn, dbname=dbname)
            # Apply up to 0008 first
            with monkeypatch.context() as mp:
                mp.setattr(db_migrator, "MIGRATIONS", db_migrator.MIGRATIONS[:8])
                assert db_migrator.apply_baseline_schema(dsn) == "APPLIED"
            # Upgrade from 0008 -> 0009 + 0010
            assert db_migrator.apply_baseline_schema(dsn) == "APPLIED"
            assert db_migrator.apply_baseline_schema(dsn) == "ALREADY_APPLIED"
        finally:
            admin.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(dbname)))
