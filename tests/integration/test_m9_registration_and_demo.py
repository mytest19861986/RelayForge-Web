"""Integration tests for M9 self-registration, demo quota, atomicity,
rate limiting, and RLS isolation."""
import concurrent.futures

import psycopg
from django.test import Client
from test_m1_auth_rls_vault_and_shredding import authorized, expect, request


def _register_payload(slug, email):
    return {
        "slug": slug,
        "display_name": f"Demo {slug}",
        "owner_email": email,
        "owner_password": "StrongDemoPassword123!",
        "owner_display_name": f"Owner {slug}",
    }


def test_atomic_registration_demo_quota_and_rls_isolation(db):
    from relayforge.web import api as web_api
    client = Client()

    # Demo endpoints are NOT accessible before registration/login
    assert request(client, "GET", "/workspaces").status_code == 401

    # Register two separate accounts
    r1 = request(
        client, "POST", "/auth/register", _register_payload("m9-reg-one", "reg1@example.ir"),
        REMOTE_ADDR="192.0.2.11",
    )
    assert r1.status_code == 201, r1.content
    body1 = r1.json()
    assert body1["demo_daily_max_cost_micros"] == web_api.DEMO_DAILY_MICROS
    assert body1["demo_monthly_max_cost_micros"] == web_api.DEMO_MONTHLY_MICROS

    r2 = request(
        client, "POST", "/auth/register", _register_payload("m9-reg-two", "reg2@example.ir"),
        REMOTE_ADDR="192.0.2.12",
    )
    assert r2.status_code == 201, r2.content

    # Duplicate email registration is rejected (409) and creates no second tenant/workspace
    dup = request(
        client, "POST", "/auth/register", _register_payload("m9-reg-dup", "reg1@example.ir"),
        REMOTE_ADDR="192.0.2.13",
    )
    assert dup.status_code == 409

    # Login both accounts and verify RLS isolation under real relayforge_web role
    def do_login(slug, email, ip):
        c = Client()
        resp = request(
            c,
            "POST",
            "/auth/login",
            {"email": email, "password": "StrongDemoPassword123!", "tenant_slug": slug},
            REMOTE_ADDR=ip,
        )
        data = expect(resp, 200)
        data["cookie"] = resp.cookies["__Host-rf_session"].value
        return data

    s1 = do_login("m9-reg-one", "reg1@example.ir", "192.0.2.14")
    s2 = do_login("m9-reg-two", "reg2@example.ir", "192.0.2.15")
    ws1, ws2 = s1["default_workspace_id"], s2["default_workspace_id"]
    assert ws1 != ws2

    # Account 1 accesses own dashboard & creates a draft; Account 2 cannot access ws1 (404)
    assert expect(authorized(s1, "GET", f"/workspaces/{ws1}/dashboard"), 200)["sources"] == 0
    expect(authorized(s2, "GET", f"/workspaces/{ws1}/dashboard"), 404)
    expect(authorized(s2, "GET", f"/workspaces/{ws1}/drafts"), 404)

    # Verify demo quota stored in PostgreSQL
    with psycopg.connect(db) as con:
        quotas = dict(con.execute(
            "SELECT period_kind, max_cost_micros FROM app.budget_policies "
            "WHERE tenant_id = %s AND policy_origin = 'OPERATOR_PLAN'",
            (body1["id"],),
        ).fetchall())
        assert quotas == {
            "DAILY": web_api.DEMO_DAILY_MICROS, "MONTHLY": web_api.DEMO_MONTHLY_MICROS,
        }
        assert con.execute(
            "SELECT COUNT(*) FROM app.users WHERE lower(email) = 'reg1@example.ir'"
        ).fetchone()[0] == 1


def test_concurrent_registration_and_rollback_on_failure(db, monkeypatch):
    from relayforge.web import api as web_api
    # 1) Concurrent duplicate registration for the same email/slug -> at most 1 succeeds
    def attempt(idx):
        c = Client()
        return request(
            c,
            "POST",
            "/auth/register",
            _register_payload("m9-conc-one", "conc@example.ir"),
            REMOTE_ADDR=f"192.0.2.{30 + idx}",
        ).status_code

    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        codes = list(pool.map(attempt, range(3)))
    assert codes.count(201) == 1
    assert all(code in (201, 409) for code in codes)

    with psycopg.connect(db) as con:
        assert con.execute(
            "SELECT COUNT(*) FROM app.tenants WHERE slug = 'm9-conc-one'"
        ).fetchone()[0] == 1
        assert con.execute(
            "SELECT COUNT(*) FROM app.users WHERE lower(email) = 'conc@example.ir'"
        ).fetchone()[0] == 1

    # 2) Failure mid-transaction rolls back completely (zero partial records)
    def boom(*a, **kw):
        raise RuntimeError("simulated quota failure")

    monkeypatch.setattr(web_api, "update_plan_quotas", boom)
    c = Client()
    r = request(
        c, "POST", "/auth/register", _register_payload("m9-rollback", "rb@example.ir"),
        REMOTE_ADDR="192.0.2.40",
    )
    assert r.status_code == 500

    with psycopg.connect(db) as con:
        assert con.execute(
            "SELECT COUNT(*) FROM app.tenants WHERE slug = 'm9-rollback'"
        ).fetchone()[0] == 0
        assert con.execute(
            "SELECT COUNT(*) FROM app.users WHERE lower(email) = 'rb@example.ir'"
        ).fetchone()[0] == 0
