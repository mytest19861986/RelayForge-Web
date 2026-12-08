import os
from uuid import uuid4

import psycopg
from django.test import Client
from test_m1_auth_rls_vault_and_shredding import authorized, expect, login, provision, request


def test_shop_orders_grant_idempotency_snapshot_and_isolation(db):
    t1 = provision("m9-shop-a")
    t2 = provision("m9-shop-b")
    s1 = login("m9-shop-a", REMOTE_ADDR="192.0.2.231")
    s2 = login("m9-shop-b", REMOTE_ADDR="192.0.2.232")
    ws1 = s1["default_workspace_id"]
    ws2 = s2["default_workspace_id"]

    # 1) Default allow_orders=False -> 403 on all shop routes
    assert authorized(s1, "GET", f"/workspaces/{ws1}/shop/products").status_code == 403
    assert authorized(s1, "POST", f"/workspaces/{ws1}/shop/products", {
        "sku": "SKU-1", "title": "محصول آزمایشی", "unit_price_rial": 150000,
    }).status_code == 403

    # 2) Operator enables allow_orders for both tenants
    op = Client()
    assert request(
        op, "POST", "/operator/login", {"token": os.environ["RF_OPERATOR_BEARER_TOKEN"]},
        REMOTE_ADDR="192.0.2.233",
    ).status_code == 200
    for tid in (t1, t2):
        assert request(op, "PUT", f"/operator/tenants/{tid}/grants", {
            "allow_source": True, "allow_destination": True,
            "allow_orders": True, "allow_notification": True,
        }).status_code == 200

    # 3) Create product and order with server-side proforma calculation
    prod = expect(authorized(s1, "POST", f"/workspaces/{ws1}/shop/products", {
        "sku": "SKU-100", "title": "پکیج محتوا", "unit_price_rial": 250000,
    }), 201)["id"]
    idem = str(uuid4())
    order1 = expect(authorized(s1, "POST", f"/workspaces/{ws1}/shop/orders", {
        "customer_name": "مشتری آزمایشی",
        "customer_contact": "09000000000",
        "items": [{"product_id": prod, "quantity": 3}],
    }, HTTP_IDEMPOTENCY_KEY=idem), 201)
    assert order1["status"] == "PROFORMA"
    assert order1["total_amount_rial"] == 750000

    # 4) Idempotency: same key returns same order (200), does NOT create a second order
    replay = expect(authorized(s1, "POST", f"/workspaces/{ws1}/shop/orders", {
        "customer_name": "مشتری آزمایشی",
        "customer_contact": "09000000000",
        "items": [{"product_id": prod, "quantity": 3}],
    }, HTTP_IDEMPOTENCY_KEY=idem), 200)
    assert replay["id"] == order1["id"]
    assert len(expect(authorized(s1, "GET", f"/workspaces/{ws1}/shop/orders"), 200)["items"]) == 1

    # 5) Edit product price -> recorded order total & snapshot MUST NOT change
    expect(authorized(s1, "PATCH", f"/workspaces/{ws1}/shop/products/{prod}", {
        "unit_price_rial": 999000, "title": "پکیج گران‌شده",
    }), 200)
    detail = expect(authorized(s1, "GET", f"/workspaces/{ws1}/shop/orders/{order1['id']}"), 200)
    assert detail["total_amount_rial"] == 750000
    assert detail["items"][0]["unit_price_snapshot_rial"] == 250000
    assert detail["items"][0]["product_title_snapshot"] == "پکیج محتوا"

    # 6) Receipt submission -> RECEIPT_SUBMITTED (NEVER PAID!)
    rec = expect(authorized(s1, "POST", f"/workspaces/{ws1}/shop/orders/{order1['id']}/receipt", {
        "receipt_note": "کد پیگیری آزمایشی 123456",
    }), 200)
    assert rec["status"] == "RECEIPT_SUBMITTED"

    # 7) Invalid transition (RECEIPT_SUBMITTED -> FULFILLED) rejected with 409;
    #    valid transitions succeed & keep history
    assert authorized(s1, "PATCH", f"/workspaces/{ws1}/shop/orders/{order1['id']}/status", {
        "status": "FULFILLED",
    }).status_code == 409
    assert expect(authorized(s1, "PATCH", f"/workspaces/{ws1}/shop/orders/{order1['id']}/status", {
        "status": "PAID", "note": "تأیید رسید توسط مدیر",
    }), 200)["status"] == "PAID"
    assert expect(authorized(s1, "PATCH", f"/workspaces/{ws1}/shop/orders/{order1['id']}/status", {
        "status": "FULFILLED", "note": "تحویل شد",
    }), 200)["status"] == "FULFILLED"
    final = expect(authorized(s1, "GET", f"/workspaces/{ws1}/shop/orders/{order1['id']}"), 200)
    assert [h["to_status"] for h in final["history"]] == [
        "PROFORMA", "RECEIPT_SUBMITTED", "PAID", "FULFILLED",
    ]

    # 8) Tenant B isolation (RLS + workspace check)
    assert expect(authorized(s2, "GET", f"/workspaces/{ws2}/shop/orders"), 200)["items"] == []
    assert authorized(s2, "GET", f"/workspaces/{ws1}/shop/orders/{order1['id']}").status_code == 404
    assert authorized(s2, "GET", f"/workspaces/{ws2}/shop/orders/{order1['id']}").status_code == 404

    with psycopg.connect(db) as con:
        codes = {
            row[0] for row in con.execute(
                "SELECT action_code FROM app.audit_events WHERE target_id = %s",
                (str(order1["id"]),),
            ).fetchall()
        }
        assert {
            "SHOP_ORDER_CREATED", "SHOP_ORDER_RECEIPT_SUBMITTED", "SHOP_ORDER_STATUS_UPDATED",
        } <= codes
