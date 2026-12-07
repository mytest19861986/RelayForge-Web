"""Integration tests for M9 Stage 2.3: HttpOnly operator session, 4 grants + audit,
consent regression, and 0008->0009->0010 upgrade."""
import os
from types import SimpleNamespace

import psycopg
from django.test import Client
from psycopg import sql
from psycopg.conninfo import make_conninfo
from test_m1_auth_rls_vault_and_shredding import (
    OPERATOR,
    authorized,
    expect,
    login,
    provision,
    request,
)

from relayforge.adapters import db_migrator


def test_operator_httponly_session_logout_csrf_and_bearer_compat(db):
    op = Client()

    # 1) Login via POST /operator/login sets HttpOnly Secure cookie
    r = request(
        op, "POST", "/operator/login", {"token": "synthetic-operator-token"},
        REMOTE_ADDR="192.0.2.60",
    )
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
            def test_publish(
                self, token, chat_id, compilation, *, explicit_user_confirmation=False
            ):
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
    rl = request(
        op, "POST", "/operator/login", {"token": "synthetic-operator-token"},
        REMOTE_ADDR="192.0.2.73",
    )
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
    assert authorized(
        s1, "POST", f"/workspaces/{ws1}/destinations/{dest}/test-connection", {}
    ).status_code == 403
    assert len(calls) == 0

    # 2) Grant consent -> test-connection succeeds (200) and calls == 1
    expect(authorized(s1, "PUT", f"/workspaces/{ws1}/security/consents", {
        "provider_scope": "TELEGRAM_MESSENGER", "is_granted": True, "consent_version": "1.0",
    }), 200)
    assert authorized(
        s1, "POST", f"/workspaces/{ws1}/destinations/{dest}/test-connection", {}
    ).status_code == 200
    assert len(calls) == 1

    # 3) Revoke allow_destination via operator (consent still True)
    #    -> 403 and 0 extra gateway calls!
    g_resp = request(op, "PUT", f"/operator/tenants/{t1}/grants", {
        "allow_source": False, "allow_destination": False,
        "allow_orders": True, "allow_notification": True,
    })
    assert g_resp.status_code == 200
    assert authorized(
        s1, "POST", f"/workspaces/{ws1}/destinations/{dest}/test-connection", {}
    ).status_code == 403
    assert authorized(s1, "POST", f"/workspaces/{ws1}/sources", {
        "source_kind": "WEBHOOK_INBOUND", "webhook_platform": "telegram",
        "canonical_channel_id": "-1001234567890", "display_title": "s1",
    }).status_code == 403
    assert len(calls) == 1

    # 4) Verify audit event has actor, target, before & after
    with psycopg.connect(db) as con:
        row = con.execute(
            "SELECT details_safe_json FROM app.audit_events "
            "WHERE action_code = 'OPERATOR_GRANTS_UPDATED' AND target_id = %s",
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
        "allow_source": True, "allow_destination": True,
        "allow_orders": True, "allow_notification": True,
    }).status_code == 200
    expect(authorized(s1, "PUT", f"/workspaces/{ws1}/security/consents", {
        "provider_scope": "TELEGRAM_MESSENGER", "is_granted": False, "consent_version": "1.0",
    }), 200)
    assert authorized(
        s1, "POST", f"/workspaces/{ws1}/destinations/{dest}/test-connection", {}
    ).status_code == 403
    assert len(calls) == 1

    # Account 2 remains isolated
    assert authorized(s2, "GET", f"/workspaces/{ws1}/destinations").status_code == 404


def test_migration_0009_and_0010_upgrade_from_0008(monkeypatch):
    admin_dsn = os.environ.get("TEST_DATABASE_ADMIN_URL", "postgresql://postgres:postgres@postgres:5432/postgres")
    dbname = "rf_test_upgrade_0008_to_0010"
    with psycopg.connect(admin_dsn, autocommit=True) as admin:
        admin.execute(
            sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(dbname))
        )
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
            admin.execute(
                sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(dbname))
            )


def test_worker_dispatch_grant_consent_and_notification_enforcement(db, monkeypatch):
    from uuid import uuid4

    from django.conf import settings
    from test_m3_publishing_and_real_sigkill import destination

    from relayforge.adapters.messengers import PublishReceipt
    from relayforge.web.db import set_context
    from relayforge.web.ops_m6 import alert
    from relayforge.workers.dispatcher import Dispatcher

    with psycopg.connect(db, autocommit=True) as conn:
        conn.execute("ALTER ROLE relayforge_worker PASSWORD 'm9_worker_pw'")
    worker_dsn = make_conninfo(db, user="relayforge_worker", password="m9_worker_pw")

    t_id = provision("m9-worker-tenant")
    s = login("m9-worker-tenant", REMOTE_ADDR="192.0.2.215")
    ws = s["default_workspace_id"]
    op = Client()
    assert request(
        op, "POST", "/operator/login", {"token": os.environ["RF_OPERATOR_BEARER_TOKEN"]},
        REMOTE_ADDR="192.0.2.74",
    ).status_code == 200

    # Default grants for existing tenant: allow_source/destination/notification=True,
    # allow_orders=False
    tenants = expect(request(op, "GET", "/operator/tenants?q=m9-worker-tenant"), 200)["items"]
    assert tenants[0]["grants"] == {
        "allow_source": True, "allow_destination": True,
        "allow_orders": False, "allow_notification": True,
    }

    # Test allow_notification enforcement via shared ops_m6.alert()
    from django.db import transaction
    with transaction.atomic():
        set_context(t_id)
        assert alert(t_id, ws, "k-allowed", "INFO", "اعلان مجاز", "متن") is True
    assert len(expect(authorized(s, "GET", f"/workspaces/{ws}/notifications"), 200)["items"]) == 1

    assert request(op, "PUT", f"/operator/tenants/{t_id}/grants", {
        "allow_source": True, "allow_destination": True,
        "allow_orders": False, "allow_notification": False,
    }).status_code == 200
    with transaction.atomic():
        set_context(t_id)
        assert alert(t_id, ws, "k-blocked", "WARNING", "اعلان مسدود", "متن") is False
    assert len(expect(authorized(s, "GET", f"/workspaces/{ws}/notifications"), 200)["items"]) == 1

    # Setup secret, destination, and consent
    secret = expect(authorized(s, "POST", f"/workspaces/{ws}/security/secrets", {
        "secret_kind": "TELEGRAM_BOT_TOKEN", "label": "wbot", "raw_secret": "123456:WORKER_MOCK",
    }), 201)["id"]
    s["secret_id"] = secret
    dest = destination(db, s, "-100999888777")
    expect(authorized(s, "PUT", f"/workspaces/{ws}/security/consents", {
        "provider_scope": "TELEGRAM_MESSENGER", "is_granted": True, "consent_version": "1.0",
    }), 200)

    sent_calls = []

    class MockTelegram:
        def send_message(self, token, chat_id, payload):
            sent_calls.append((chat_id, payload))
            return PublishReceipt(f"msg-{len(sent_calls)}")

    def enqueue_task(text):
        draft = expect(authorized(s, "POST", f"/workspaces/{ws}/drafts", {
            "body_text": text,
        }), 201)["id"]
        pub = expect(authorized(s, "POST", f"/workspaces/{ws}/drafts/{draft}/publish", {
            "mode": "LIVE_PUBLISH", "destination_ids": [dest], "expected_draft_revision_no": 1,
            "explicit_user_confirmation": True,
        }, HTTP_IDEMPOTENCY_KEY=str(uuid4())), 202)
        return pub["delivery_task_ids"][0]

    dispatcher = Dispatcher(
        worker_dsn, "w-m9", settings.VAULT, connectors={"TELEGRAM": MockTelegram}
    )

    # Scenario 1: Allowed task -> exactly 1 mock gateway call, status SENT
    enqueue_task("پیام مجاز ۱")
    assert dispatcher.process_one() is True
    assert len(sent_calls) == 1

    # Scenario 2: Task queued, then allow_destination revoked before worker runs
    #              -> 0 new calls, FAILED with clear code
    task2 = enqueue_task("پیام مسدود با مجوز مقصد")
    assert request(op, "PUT", f"/operator/tenants/{t_id}/grants", {
        "allow_source": True, "allow_destination": False,
        "allow_orders": False, "allow_notification": True,
    }).status_code == 200
    assert dispatcher.process_one() is True
    assert len(sent_calls) == 1
    with psycopg.connect(db) as con:
        st, err = con.execute(
            "SELECT status, last_error_class FROM app.delivery_tasks WHERE id = %s", (task2,)
        ).fetchone()
        assert st == "FAILED" and err == "TENANT_DESTINATION_GRANT_REVOKED"

    # Scenario 3: Re-enable allow_destination, queue task, then revoke consent before worker runs
    #             -> 0 new calls, FAILED
    assert request(op, "PUT", f"/operator/tenants/{t_id}/grants", {
        "allow_source": True, "allow_destination": True,
        "allow_orders": False, "allow_notification": True,
    }).status_code == 200
    task3 = enqueue_task("پیام مسدود با لغو رضایت")
    expect(authorized(s, "PUT", f"/workspaces/{ws}/security/consents", {
        "provider_scope": "TELEGRAM_MESSENGER", "is_granted": False, "consent_version": "1.0",
    }), 200)
    assert dispatcher.process_one() is True
    assert len(sent_calls) == 1
    with psycopg.connect(db) as con:
        st, err = con.execute(
            "SELECT status, last_error_class FROM app.delivery_tasks WHERE id = %s", (task3,)
        ).fetchone()
        assert st == "FAILED" and err == "PROVIDER_CONSENT_REVOKED"

    # Scenario 4: Worker restart / re-run must NOT re-send blocked or UNCERTAIN tasks
    dispatcher2 = Dispatcher(
        worker_dsn, "w-m9-restart", settings.VAULT, connectors={"TELEGRAM": MockTelegram}
    )
    assert dispatcher2.process_one() is False
    assert len(sent_calls) == 1
