from typing import Literal
from uuid import UUID, uuid4

from django.db import transaction
from django.http import JsonResponse
from ninja import Router, Schema
from pydantic import Field

from relayforge.web.db import audit, first, rows, set_context
from relayforge.web.endpoints import ack, require_workspace
from relayforge.web.problems import ProblemError

OPERATOR = "operator"
TicketStatus = Literal["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "CLOSED"]

router = Router()


class TicketCreate(Schema):
    subject: str = Field(min_length=2, max_length=200)
    message: str = Field(min_length=2, max_length=4000)


class TicketReply(Schema):
    message: str = Field(min_length=1, max_length=4000)


class OperatorTicketReply(Schema):
    message: str = Field(min_length=1, max_length=4000)
    status: TicketStatus | None = None


class OperatorTicketStatus(Schema):
    status: TicketStatus


@router.get("/workspaces/{wsId}/tickets")
def list_workspace_tickets(request, wsId: UUID):
    require_workspace(wsId)
    items = rows(
        """
        SELECT id, subject, status, created_at, updated_at
        FROM app.support_tickets
        WHERE workspace_id = %s
        ORDER BY updated_at DESC, id DESC
        LIMIT 100
        """,
        (wsId,),
    )
    return {"items": items}


@router.post("/workspaces/{wsId}/tickets")
def create_workspace_ticket(request, wsId: UUID, data: TicketCreate):
    require_workspace(wsId)
    ticket_id = uuid4()
    msg_id = uuid4()
    tenant_id = request.tenant["tenant_id"]
    user_id = request.tenant.get("user_id")
    author = request.tenant.get("email") or "کاربر"
    with transaction.atomic():
        rows(
            """
            INSERT INTO app.support_tickets
                (id, tenant_id, workspace_id, created_by_user_id, subject, status)
            VALUES (%s, %s, %s, %s, %s, 'OPEN')
            """,
            (ticket_id, tenant_id, wsId, user_id, data.subject.strip()),
        )
        rows(
            """
            INSERT INTO app.support_ticket_messages
                (id, tenant_id, ticket_id, author_role, author_label, body_text)
            VALUES (%s, %s, %s, 'USER', %s, %s)
            """,
            (msg_id, tenant_id, ticket_id, author, data.message.strip()),
        )
        audit(request, "TICKET_CREATED", "SUPPORT_TICKET", ticket_id, workspace=wsId)
    return JsonResponse(ack(request, id=ticket_id, status="OPEN"), status=201)


@router.get("/workspaces/{wsId}/tickets/{ticketId}")
def get_workspace_ticket(request, wsId: UUID, ticketId: UUID):
    require_workspace(wsId)
    ticket = first(
        """
        SELECT id, subject, status, created_at, updated_at
        FROM app.support_tickets
        WHERE id = %s AND workspace_id = %s
        """,
        (ticketId, wsId),
    )
    if not ticket:
        raise ProblemError(404)
    messages = rows(
        """
        SELECT id, author_role, author_label, body_text, created_at
        FROM app.support_ticket_messages
        WHERE ticket_id = %s
        ORDER BY created_at ASC, id ASC
        """,
        (ticketId,),
    )
    ticket["messages"] = messages
    return ticket


@router.post("/workspaces/{wsId}/tickets/{ticketId}/messages")
def reply_workspace_ticket(request, wsId: UUID, ticketId: UUID, data: TicketReply):
    require_workspace(wsId)
    ticket = first(
        "SELECT id, status FROM app.support_tickets WHERE id = %s AND workspace_id = %s",
        (ticketId, wsId),
    )
    if not ticket:
        raise ProblemError(404)
    if ticket["status"] == "CLOSED":
        raise ProblemError(409)
    msg_id = uuid4()
    tenant_id = request.tenant["tenant_id"]
    author = request.tenant.get("email") or "کاربر"
    next_status = "OPEN" if ticket["status"] == "WAITING_CUSTOMER" else ticket["status"]
    with transaction.atomic():
        rows(
            """
            INSERT INTO app.support_ticket_messages
                (id, tenant_id, ticket_id, author_role, author_label, body_text)
            VALUES (%s, %s, %s, 'USER', %s, %s)
            """,
            (msg_id, tenant_id, ticketId, author, data.message.strip()),
        )
        rows(
            "UPDATE app.support_tickets SET status = %s, updated_at = clock_timestamp() "
            "WHERE id = %s",
            (next_status, ticketId),
        )
        audit(request, "TICKET_USER_REPLIED", "SUPPORT_TICKET", ticketId, workspace=wsId)
    return JsonResponse(ack(request, id=msg_id, status=next_status), status=201)


def register_operator_ticket_routes(api, operator_auth):
    @api.get("/operator/tickets", auth=operator_auth)
    def operator_list_tickets(request, status: str = ""):
        items = rows(
            """
            SELECT tk.id, tk.tenant_id, tk.workspace_id, tk.subject, tk.status,
                   tk.created_at, tk.updated_at, t.slug AS tenant_slug,
                   t.display_name AS tenant_name
            FROM app.support_tickets tk
            JOIN app.tenants t ON t.id = tk.tenant_id
            WHERE (%s = '' OR tk.status = %s)
            ORDER BY tk.updated_at DESC, tk.id DESC
            LIMIT 100
            """,
            (status, status),
            using=OPERATOR,
        )
        return {"items": items}

    @api.get("/operator/tickets/{ticketId}", auth=operator_auth)
    def operator_get_ticket(request, ticketId: UUID):
        ticket = first(
            """
            SELECT tk.id, tk.tenant_id, tk.workspace_id, tk.subject, tk.status,
                   tk.created_at, tk.updated_at, t.slug AS tenant_slug,
                   t.display_name AS tenant_name
            FROM app.support_tickets tk
            JOIN app.tenants t ON t.id = tk.tenant_id
            WHERE tk.id = %s
            """,
            (ticketId,),
            using=OPERATOR,
        )
        if not ticket:
            raise ProblemError(404)
        messages = rows(
            """
            SELECT id, author_role, author_label, body_text, created_at
            FROM app.support_ticket_messages
            WHERE ticket_id = %s
            ORDER BY created_at ASC, id ASC
            """,
            (ticketId,),
            using=OPERATOR,
        )
        ticket["messages"] = messages
        return ticket

    @api.post("/operator/tickets/{ticketId}/reply", auth=operator_auth)
    def operator_reply_ticket(request, ticketId: UUID, data: OperatorTicketReply):
        actor = getattr(request, "operator_actor", "operator")
        with transaction.atomic(using=OPERATOR):
            ticket = first(
                "SELECT id, tenant_id, workspace_id, status FROM app.support_tickets WHERE id = %s",
                (ticketId,),
                using=OPERATOR,
            )
            if not ticket:
                raise ProblemError(404)
            set_context(ticket["tenant_id"], using=OPERATOR)
            next_status = data.status or "WAITING_CUSTOMER"
            msg_id = uuid4()
            rows(
                """
                INSERT INTO app.support_ticket_messages
                    (id, tenant_id, ticket_id, author_role, author_label, body_text)
                VALUES (%s, %s, %s, 'OPERATOR', %s, %s)
                """,
                (msg_id, ticket["tenant_id"], ticketId, actor, data.message.strip()),
                using=OPERATOR,
            )
            rows(
                "UPDATE app.support_tickets SET status = %s, "
                "updated_at = clock_timestamp() WHERE id = %s",
                (next_status, ticketId),
                using=OPERATOR,
            )
            request.tenant = {"tenant_id": ticket["tenant_id"], "role": "OPERATOR"}
            audit(
                request,
                "TICKET_OPERATOR_REPLIED",
                "SUPPORT_TICKET",
                ticketId,
                workspace=ticket["workspace_id"],
                details={
                    "actor": actor,
                    "before_status": ticket["status"],
                    "after_status": next_status,
                },
                using=OPERATOR,
            )
        return JsonResponse(ack(request, id=msg_id, status=next_status), status=201)

    @api.patch("/operator/tickets/{ticketId}/status", auth=operator_auth)
    def operator_update_ticket_status(request, ticketId: UUID, data: OperatorTicketStatus):
        actor = getattr(request, "operator_actor", "operator")
        with transaction.atomic(using=OPERATOR):
            ticket = first(
                "SELECT id, tenant_id, workspace_id, status FROM app.support_tickets WHERE id = %s",
                (ticketId,),
                using=OPERATOR,
            )
            if not ticket:
                raise ProblemError(404)
            set_context(ticket["tenant_id"], using=OPERATOR)
            rows(
                "UPDATE app.support_tickets SET status = %s, "
                "updated_at = clock_timestamp() WHERE id = %s",
                (data.status, ticketId),
                using=OPERATOR,
            )
            request.tenant = {"tenant_id": ticket["tenant_id"], "role": "OPERATOR"}
            audit(
                request,
                "TICKET_STATUS_UPDATED",
                "SUPPORT_TICKET",
                ticketId,
                workspace=ticket["workspace_id"],
                details={
                    "actor": actor,
                    "before_status": ticket["status"],
                    "after_status": data.status,
                },
                using=OPERATOR,
            )
        return ack(request, id=ticketId, status=data.status)
