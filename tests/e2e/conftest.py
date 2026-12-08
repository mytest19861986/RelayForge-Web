"""E2E infrastructure (T-016): boots the real RelayForge/Django server on a
local port against a throwaway PostgreSQL 16 database, seeds two tenants via
the public registration API and exposes three isolated Playwright contexts
(User A, User B, Operator) with separate HttpOnly cookie jars (no localStorage).

Skips cleanly via pytest.importorskip("playwright.sync_api") when playwright or
its browsers are missing, and when the local PostgreSQL admin DSN
(TEST_DATABASE_ADMIN_URL) is unreachable, so the ordinary M0..M9 suite never
breaks (AC-016.5). The driven flows never trigger real messenger/SMS/payment
delivery (AC-016.1). Evidence screenshots go to artifacts/e2e_screenshots/.
"""
import base64
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import psycopg
import pytest
from psycopg import sql
from psycopg.conninfo import make_conninfo

REPO_ROOT = Path(__file__).resolve().parents[2]
SHOTS_DIR = REPO_ROOT / "artifacts" / "e2e_screenshots"
DB_NAME = "rf_e2e_p1_m3"
PASSWORD = "StrongE2ePassword123!"
OP_TOKEN = os.environ.get("RF_OPERATOR_BEARER_TOKEN", "synthetic-e2e-operator-token")
ADMIN_DSN = os.environ.get(
    "TEST_DATABASE_ADMIN_URL", "postgresql://postgres:postgres@127.0.0.1:55432/postgres"
)


def _post_json(base_url, path, payload):
    request = urllib.request.Request(
        base_url + path,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read())


def _drop_db(conn):
    conn.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(DB_NAME)))


def _db_url(role, password, netloc):
    return urlunsplit(("postgresql", f"{role}:{password}@{netloc}", f"/{DB_NAME}", "", ""))


@pytest.fixture(scope="session")
def base_url():
    """Real Django/RelayForge dev server on a local port (AC-016.2)."""
    try:
        conn = psycopg.connect(ADMIN_DSN, autocommit=True, connect_timeout=5)
    except psycopg.OperationalError as exc:
        pytest.skip(f"local PostgreSQL admin DSN unreachable: {exc}")
    log_path = REPO_ROOT / "artifacts" / "e2e_server.log"
    log_path.parent.mkdir(parents=True, exist_ok=True)
    server_log = log_path.open("w")
    proc = None
    try:
        if conn.info.server_version // 10000 != 16:
            pytest.skip(f"PostgreSQL 16 required, found {conn.info.server_version}")
        _drop_db(conn)
        conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(DB_NAME)))
        from relayforge.adapters.db_migrator import apply_baseline_schema

        assert apply_baseline_schema(make_conninfo(ADMIN_DSN, dbname=DB_NAME)) == "APPLIED"
        conn.execute("ALTER ROLE relayforge_web PASSWORD 'e2e_web_only'")
        conn.execute("ALTER ROLE relayforge_operator PASSWORD 'e2e_operator_only'")
        netloc = urlsplit(ADMIN_DSN).netloc.rsplit("@", 1)[-1]
        web_url = _db_url("relayforge_web", "e2e_web_only", netloc)
        operator_url = _db_url("relayforge_operator", "e2e_operator_only", netloc)
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        proc = subprocess.Popen(
            [sys.executable, "-m", "django", "runserver", f"127.0.0.1:{port}", "--noreload"],
            cwd=REPO_ROOT,
            env={
                **os.environ,
                "DJANGO_SETTINGS_MODULE": "relayforge.web.settings",
                "DJANGO_SECRET_KEY": "synthetic-e2e-django-key",
                "RF_MASTER_KEK_B64": base64.b64encode(b"k" * 32).decode(),
                "RF_OPERATOR_BEARER_TOKEN": OP_TOKEN,
                "RF_ALLOWED_HOSTS": "127.0.0.1",
                "RF_ALLOW_INSECURE_LOCAL_COOKIE": "true",
                "DATABASE_WEB_URL": web_url,
                "DATABASE_OPERATOR_URL": operator_url,
                "PYTHONPATH": str(REPO_ROOT / "src"),
            },
            stdout=server_log,
            stderr=subprocess.STDOUT,
        )
        url = f"http://127.0.0.1:{port}"
        deadline = time.monotonic() + 90
        while True:
            try:
                with urllib.request.urlopen(url + "/api/v1/health", timeout=2) as response:
                    if response.status == 200:
                        break
            except Exception:
                if proc.poll() is not None or time.monotonic() > deadline:
                    pytest.fail("RelayForge dev server did not become healthy in 90s")
                time.sleep(0.4)
        yield url
    finally:
        if proc is not None:
            proc.terminate()
            try:
                proc.wait(10)
            except subprocess.TimeoutExpired:
                proc.kill()
        server_log.close()
        _drop_db(conn)
        conn.close()


@pytest.fixture(scope="session")
def browser():
    pytest.importorskip("playwright.sync_api")
    from playwright.sync_api import sync_playwright

    with sync_playwright() as playwright:
        try:
            chromium = playwright.chromium.launch()
        except Exception as exc:
            pytest.skip(f"chromium browser unavailable (playwright install chromium): {exc}")
        yield chromium
        chromium.close()


@pytest.fixture(scope="session")
def accounts(base_url):
    """Two isolated tenants registered through the public API."""

    def seed(slug, email):
        body = _post_json(base_url, "/api/v1/auth/register", {
            "slug": slug,
            "display_name": f"مستأجر {slug}",
            "owner_email": email,
            "owner_password": PASSWORD,
            "owner_display_name": f"مالک {slug}",
        })
        return {"email": email, "slug": slug, "workspace": body["default_workspace_id"]}

    return {
        "a": seed("e2e-alpha", "alpha.e2e@example.ir"),
        "b": seed("e2e-beta", "beta.e2e@example.ir"),
        "password": PASSWORD,
        "op_token": OP_TOKEN,
    }


def _user_login(browser, base_url, account, password):
    context = browser.new_context()
    page = context.new_page()
    page.goto(base_url + "/")
    page.fill('#login input[name="email"]', account["email"])
    page.fill('#login input[name="tenant_slug"]', account["slug"])
    page.fill('#login input[name="password"]', password)
    page.click('#login button[type="submit"]')
    page.locator("#studio").wait_for(state="visible", timeout=20000)
    return context, page


@pytest.fixture(scope="session")
def page_a(browser, base_url, accounts):
    context, page = _user_login(browser, base_url, accounts["a"], accounts["password"])
    yield page
    context.close()


@pytest.fixture(scope="session")
def page_b(browser, base_url, accounts):
    context, page = _user_login(browser, base_url, accounts["b"], accounts["password"])
    yield page
    context.close()


@pytest.fixture(scope="session")
def page_op(browser, base_url, accounts):
    context = browser.new_context()
    page = context.new_page()
    page.goto(base_url + "/operator")
    page.fill('input[name="token"]', accounts["op_token"])
    page.click("#operator form button[type='submit']")
    page.locator("#operator .operator-grid").wait_for(state="visible", timeout=20000)
    page.get_by_role("row").filter(has_text="e2e-alpha").wait_for(state="visible", timeout=20000)
    yield page
    context.close()


@pytest.fixture
def snap():
    """Evidence screenshot into artifacts/e2e_screenshots/ (AC-016.4)."""

    def take(page, name):
        SHOTS_DIR.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(SHOTS_DIR / f"{name}.png"), full_page=True)

    return take
