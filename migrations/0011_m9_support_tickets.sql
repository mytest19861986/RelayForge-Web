-- M9 Stage 2.4: Multi-tenant Support Tickets with strict RLS
CREATE TABLE IF NOT EXISTS app.support_tickets (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES app.tenants(id) ON DELETE CASCADE,
    workspace_id UUID NOT NULL REFERENCES app.workspaces(id) ON DELETE CASCADE,
    created_by_user_id UUID REFERENCES app.users(id) ON DELETE SET NULL,
    subject TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'CLOSED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp()
);

CREATE TABLE IF NOT EXISTS app.support_ticket_messages (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES app.tenants(id) ON DELETE CASCADE,
    ticket_id UUID NOT NULL REFERENCES app.support_tickets(id) ON DELETE CASCADE,
    author_role TEXT NOT NULL CHECK (author_role IN ('USER', 'OPERATOR')),
    author_label TEXT NOT NULL,
    body_text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_tenant_ws ON app.support_tickets (tenant_id, workspace_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket ON app.support_ticket_messages (ticket_id, created_at ASC);

GRANT SELECT, INSERT, UPDATE ON app.support_tickets TO relayforge_web, relayforge_operator;
GRANT SELECT, INSERT ON app.support_ticket_messages TO relayforge_web, relayforge_operator;

ALTER TABLE app.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.support_tickets FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS support_tickets_migrator ON app.support_tickets;
CREATE POLICY support_tickets_migrator ON app.support_tickets FOR ALL TO relayforge_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS support_tickets_operator ON app.support_tickets;
CREATE POLICY support_tickets_operator ON app.support_tickets FOR ALL TO relayforge_operator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS support_tickets_tenant ON app.support_tickets;
CREATE POLICY support_tickets_tenant ON app.support_tickets FOR ALL TO relayforge_web
    USING (tenant_id = NULLIF(pg_catalog.current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(pg_catalog.current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE app.support_ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.support_ticket_messages FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS support_ticket_messages_migrator ON app.support_ticket_messages;
CREATE POLICY support_ticket_messages_migrator ON app.support_ticket_messages FOR ALL TO relayforge_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS support_ticket_messages_operator ON app.support_ticket_messages;
CREATE POLICY support_ticket_messages_operator ON app.support_ticket_messages FOR ALL TO relayforge_operator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS support_ticket_messages_tenant ON app.support_ticket_messages;
CREATE POLICY support_ticket_messages_tenant ON app.support_ticket_messages FOR ALL TO relayforge_web
    USING (tenant_id = NULLIF(pg_catalog.current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(pg_catalog.current_setting('app.tenant_id', true), '')::uuid);
