import os

import psycopg
from django.test import Client
from test_m1_auth_rls_vault_and_shredding import authorized, expect, login, provision, request


def test_support_tickets_lifecycle_isolation_and_audit(db):
    provision("m9-ticket-a")
    provision("m9-ticket-b")
    s1 = login("m9-ticket-a", REMOTE_ADDR="192.0.2.221")
    s2 = login("m9-ticket-b", REMOTE_ADDR="192.0.2.222")
    ws1 = s1["default_workspace_id"]
    ws2 = s2["default_workspace_id"]

    # 1) User A creates ticket
    created = expect(authorized(s1, "POST", f"/workspaces/{ws1}/tickets", {
        "subject": "مشکل اتصال کانال تلگرام",
        "message": "پس از ثبت توکن، وضعیت اتصال بررسی نمی‌شود.",
    }), 201)
    tid = created["id"]
    assert created["status"] == "OPEN"

    # User A lists & views ticket
    items_a = expect(authorized(s1, "GET", f"/workspaces/{ws1}/tickets"), 200)["items"]
    assert any(item["id"] == tid for item in items_a)
    detail_a = expect(authorized(s1, "GET", f"/workspaces/{ws1}/tickets/{tid}"), 200)
    assert len(detail_a["messages"]) == 1

    # 2) User B cannot see or reply to User A's ticket (RLS + workspace isolation)
    assert expect(authorized(s2, "GET", f"/workspaces/{ws2}/tickets"), 200)["items"] == []
    assert authorized(s2, "GET", f"/workspaces/{ws1}/tickets/{tid}").status_code == 404
    assert authorized(s2, "GET", f"/workspaces/{ws2}/tickets/{tid}").status_code == 404
    assert authorized(
        s2, "POST", f"/workspaces/{ws2}/tickets/{tid}/messages", {"message": "نفوذ"}
    ).status_code == 404

    # Regular user rejected on operator ticket APIs
    assert authorized(s1, "GET", "/operator/tickets").status_code == 401

    # 3) Operator logs in, lists, replies, and updates status
    op = Client()
    assert request(
        op, "POST", "/operator/login", {"token": os.environ["RF_OPERATOR_BEARER_TOKEN"]},
        REMOTE_ADDR="192.0.2.223",
    ).status_code == 200
    op_list = expect(request(op, "GET", "/operator/tickets"), 200)["items"]
    assert any(item["id"] == tid for item in op_list)
    op_reply = expect(request(op, "POST", f"/operator/tickets/{tid}/reply", {
        "message": "لطفاً رضایت پروایدر تلگرام را در صفحه مقصد تأیید کنید.",
        "status": "WAITING_CUSTOMER",
    }), 201)
    assert op_reply["status"] == "WAITING_CUSTOMER"

    # 4) User A sees operator reply and replies back (reopens to OPEN)
    detail_a2 = expect(authorized(s1, "GET", f"/workspaces/{ws1}/tickets/{tid}"), 200)
    assert detail_a2["status"] == "WAITING_CUSTOMER"
    assert len(detail_a2["messages"]) == 2
    assert detail_a2["messages"][1]["author_role"] == "OPERATOR"

    user_reply = expect(authorized(s1, "POST", f"/workspaces/{ws1}/tickets/{tid}/messages", {
        "message": "تأیید کردم و مشکل حل شد، سپاس.",
    }), 201)
    assert user_reply["status"] == "OPEN"

    # 5) Operator closes ticket -> further user replies return 409
    assert expect(
        request(op, "PATCH", f"/operator/tickets/{tid}/status", {"status": "CLOSED"}), 200
    )["status"] == "CLOSED"
    assert authorized(
        s1, "POST", f"/workspaces/{ws1}/tickets/{tid}/messages", {"message": "بعد از بستن"}
    ).status_code == 409

    # 6) Audit events recorded
    with psycopg.connect(db) as con:
        codes = {
            row[0] for row in con.execute(
                "SELECT action_code FROM app.audit_events WHERE target_id = %s",
                (str(tid),),
            ).fetchall()
        }
        assert {
            "TICKET_CREATED", "TICKET_OPERATOR_REPLIED",
            "TICKET_USER_REPLIED", "TICKET_STATUS_UPDATED",
        } <= codes
