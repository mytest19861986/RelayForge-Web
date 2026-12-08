from typing import Literal
from uuid import UUID, uuid4

from django.db import transaction
from django.http import JsonResponse
from ninja import Router, Schema
from pydantic import Field

from relayforge.web.db import audit, first, rows
from relayforge.web.destinations_m2 import require_tenant_grant
from relayforge.web.endpoints import ack, require_permission, require_workspace
from relayforge.web.problems import ProblemError

OrderStatus = Literal["PROFORMA", "RECEIPT_SUBMITTED", "PAID", "FULFILLED", "CANCELLED"]

ALLOWED_TRANSITIONS = {
    "PROFORMA": {"RECEIPT_SUBMITTED", "PAID", "CANCELLED"},
    "RECEIPT_SUBMITTED": {"PAID", "CANCELLED"},
    "PAID": {"FULFILLED", "CANCELLED"},
    "FULFILLED": set(),
    "CANCELLED": set(),
}

router = Router()


class ProductCreate(Schema):
    sku: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=160)
    unit_price_rial: int = Field(ge=0, le=10_000_000_000)


class ProductUpdate(Schema):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    unit_price_rial: int | None = Field(default=None, ge=0, le=10_000_000_000)
    is_active: bool | None = None


class OrderItemInput(Schema):
    product_id: UUID
    quantity: int = Field(ge=1, le=10000)


class OrderCreate(Schema):
    customer_name: str = Field(min_length=1, max_length=160)
    customer_contact: str = Field(default="", max_length=160)
    items: list[OrderItemInput] = Field(min_length=1, max_length=50)


class ReceiptInput(Schema):
    receipt_note: str = Field(min_length=2, max_length=500)


class OrderStatusInput(Schema):
    status: OrderStatus
    note: str = Field(default="", max_length=300)


@router.get("/workspaces/{wsId}/shop/products")
def list_products(request, wsId: UUID):
    require_tenant_grant(request.tenant["tenant_id"], "allow_orders")
    require_workspace(wsId)
    items = rows(
        """
        SELECT id, sku, title, unit_price_rial, is_active, created_at, updated_at
        FROM app.shop_products
        WHERE workspace_id = %s
        ORDER BY created_at DESC, id DESC
        LIMIT 100
        """,
        (wsId,),
    )
    return {"items": items}


@router.post("/workspaces/{wsId}/shop/products")
def create_product(request, wsId: UUID, data: ProductCreate):
    require_permission(request, "manage_workspaces")
    require_tenant_grant(request.tenant["tenant_id"], "allow_orders")
    require_workspace(wsId)
    pid = uuid4()
    tenant_id = request.tenant["tenant_id"]
    with transaction.atomic():
        if first(
            "SELECT 1 FROM app.shop_products WHERE workspace_id = %s AND sku = %s",
            (wsId, data.sku.strip()),
        ):
            raise ProblemError(409)
        rows(
            """
            INSERT INTO app.shop_products (id, tenant_id, workspace_id, sku, title, unit_price_rial)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (pid, tenant_id, wsId, data.sku.strip(), data.title.strip(), data.unit_price_rial),
        )
        audit(request, "SHOP_PRODUCT_CREATED", "SHOP_PRODUCT", pid, workspace=wsId)
    return JsonResponse(ack(request, id=pid), status=201)


@router.patch("/workspaces/{wsId}/shop/products/{productId}")
def update_product(request, wsId: UUID, productId: UUID, data: ProductUpdate):
    require_permission(request, "manage_workspaces")
    require_tenant_grant(request.tenant["tenant_id"], "allow_orders")
    require_workspace(wsId)
    with transaction.atomic():
        cur = first(
            "SELECT id, title, unit_price_rial, is_active FROM app.shop_products "
            "WHERE id = %s AND workspace_id = %s FOR UPDATE",
            (productId, wsId),
        )
        if not cur:
            raise ProblemError(404)
        rows(
            """
            UPDATE app.shop_products
            SET title = %s, unit_price_rial = %s, is_active = %s, updated_at = clock_timestamp()
            WHERE id = %s
            """,
            (
                data.title.strip() if data.title is not None else cur["title"],
                data.unit_price_rial
                if data.unit_price_rial is not None
                else cur["unit_price_rial"],
                data.is_active if data.is_active is not None else cur["is_active"],
                productId,
            ),
        )
        audit(request, "SHOP_PRODUCT_UPDATED", "SHOP_PRODUCT", productId, workspace=wsId)
    return ack(request, id=productId)


@router.get("/workspaces/{wsId}/shop/orders")
def list_orders(request, wsId: UUID):
    require_tenant_grant(request.tenant["tenant_id"], "allow_orders")
    require_workspace(wsId)
    items = rows(
        """
        SELECT id, customer_name, customer_contact, status, total_amount_rial,
               receipt_note, created_at, updated_at
        FROM app.shop_orders
        WHERE workspace_id = %s
        ORDER BY created_at DESC, id DESC
        LIMIT 100
        """,
        (wsId,),
    )
    return {"items": items}


@router.post("/workspaces/{wsId}/shop/orders")
def create_order(request, wsId: UUID, data: OrderCreate):
    require_tenant_grant(request.tenant["tenant_id"], "allow_orders")
    require_workspace(wsId)
    idem = (request.headers.get("Idempotency-Key") or "").strip() or str(uuid4())
    tenant_id = request.tenant["tenant_id"]
    with transaction.atomic():
        existing = first(
            "SELECT id, status, total_amount_rial FROM app.shop_orders "
            "WHERE workspace_id = %s AND idempotency_key = %s",
            (wsId, idem),
        )
        if existing:
            return JsonResponse(
                ack(
                    request,
                    id=existing["id"],
                    status=existing["status"],
                    total_amount_rial=existing["total_amount_rial"],
                    idempotent_replay=True,
                ),
                status=200,
            )
        resolved = []
        total = 0
        for item in data.items:
            prod = first(
                "SELECT id, title, unit_price_rial, is_active FROM app.shop_products "
                "WHERE id = %s AND workspace_id = %s",
                (item.product_id, wsId),
            )
            if not prod or not prod["is_active"]:
                raise ProblemError(404)
            line_total = int(prod["unit_price_rial"]) * int(item.quantity)
            total += line_total
            resolved.append(
                (prod["id"], prod["title"], int(prod["unit_price_rial"]),
                 int(item.quantity), line_total)
            )
        order_id = uuid4()
        rows(
            """
            INSERT INTO app.shop_orders
                (id, tenant_id, workspace_id, idempotency_key, customer_name,
                 customer_contact, status, total_amount_rial)
            VALUES (%s, %s, %s, %s, %s, %s, 'PROFORMA', %s)
            """,
            (order_id, tenant_id, wsId, idem, data.customer_name.strip(),
             data.customer_contact.strip(), total),
        )
        for pid, title_snap, price_snap, qty, line_total in resolved:
            rows(
                """
                INSERT INTO app.shop_order_items
                    (id, tenant_id, order_id, product_id, product_title_snapshot,
                     unit_price_snapshot_rial, quantity, line_total_rial)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (uuid4(), tenant_id, order_id, pid, title_snap, price_snap, qty, line_total),
            )
        rows(
            """
            INSERT INTO app.shop_order_history
                (id, tenant_id, order_id, from_status, to_status, actor_role, note)
            VALUES (%s, %s, %s, NULL, 'PROFORMA', %s, 'صدور پیش‌فاکتور اولیه')
            """,
            (uuid4(), tenant_id, order_id, request.tenant["role"]),
        )
        audit(
            request,
            "SHOP_ORDER_CREATED",
            "SHOP_ORDER",
            order_id,
            workspace=wsId,
            details={"total_amount_rial": total},
        )
    return JsonResponse(
        ack(request, id=order_id, status="PROFORMA", total_amount_rial=total),
        status=201,
    )


@router.get("/workspaces/{wsId}/shop/orders/{orderId}")
def get_order(request, wsId: UUID, orderId: UUID):
    require_tenant_grant(request.tenant["tenant_id"], "allow_orders")
    require_workspace(wsId)
    order = first(
        """
        SELECT id, customer_name, customer_contact, status, total_amount_rial,
               receipt_note, created_at, updated_at
        FROM app.shop_orders WHERE id = %s AND workspace_id = %s
        """,
        (orderId, wsId),
    )
    if not order:
        raise ProblemError(404)
    order["items"] = rows(
        """
        SELECT id, product_id, product_title_snapshot, unit_price_snapshot_rial,
               quantity, line_total_rial
        FROM app.shop_order_items WHERE order_id = %s ORDER BY id ASC
        """,
        (orderId,),
    )
    order["history"] = rows(
        """
        SELECT id, from_status, to_status, actor_role, note, created_at
        FROM app.shop_order_history WHERE order_id = %s ORDER BY created_at ASC, id ASC
        """,
        (orderId,),
    )
    return order


@router.post("/workspaces/{wsId}/shop/orders/{orderId}/receipt")
def submit_receipt(request, wsId: UUID, orderId: UUID, data: ReceiptInput):
    require_tenant_grant(request.tenant["tenant_id"], "allow_orders")
    require_workspace(wsId)
    tenant_id = request.tenant["tenant_id"]
    with transaction.atomic():
        cur = first(
            "SELECT id, status FROM app.shop_orders WHERE id = %s AND workspace_id = %s FOR UPDATE",
            (orderId, wsId),
        )
        if not cur:
            raise ProblemError(404)
        if cur["status"] != "PROFORMA":
            raise ProblemError(409)
        rows(
            "UPDATE app.shop_orders SET status = 'RECEIPT_SUBMITTED', receipt_note = %s, "
            "updated_at = clock_timestamp() WHERE id = %s",
            (data.receipt_note.strip(), orderId),
        )
        rows(
            """
            INSERT INTO app.shop_order_history
                (id, tenant_id, order_id, from_status, to_status, actor_role, note)
            VALUES (%s, %s, %s, 'PROFORMA', 'RECEIPT_SUBMITTED', %s, %s)
            """,
            (uuid4(), tenant_id, orderId, request.tenant["role"], data.receipt_note.strip()),
        )
        audit(request, "SHOP_ORDER_RECEIPT_SUBMITTED", "SHOP_ORDER", orderId, workspace=wsId)
    return ack(request, id=orderId, status="RECEIPT_SUBMITTED")


@router.patch("/workspaces/{wsId}/shop/orders/{orderId}/status")
def update_order_status(request, wsId: UUID, orderId: UUID, data: OrderStatusInput):
    require_permission(request, "manage_workspaces")
    require_tenant_grant(request.tenant["tenant_id"], "allow_orders")
    require_workspace(wsId)
    tenant_id = request.tenant["tenant_id"]
    with transaction.atomic():
        cur = first(
            "SELECT id, status FROM app.shop_orders WHERE id = %s AND workspace_id = %s FOR UPDATE",
            (orderId, wsId),
        )
        if not cur:
            raise ProblemError(404)
        if data.status not in ALLOWED_TRANSITIONS.get(cur["status"], set()):
            raise ProblemError(409)
        rows(
            "UPDATE app.shop_orders SET status = %s, updated_at = clock_timestamp() WHERE id = %s",
            (data.status, orderId),
        )
        rows(
            """
            INSERT INTO app.shop_order_history
                (id, tenant_id, order_id, from_status, to_status, actor_role, note)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (uuid4(), tenant_id, orderId, cur["status"], data.status,
             request.tenant["role"], data.note.strip()),
        )
        audit(
            request,
            "SHOP_ORDER_STATUS_UPDATED",
            "SHOP_ORDER",
            orderId,
            workspace=wsId,
            details={"from": cur["status"], "to": data.status},
        )
    return ack(request, id=orderId, status=data.status)
