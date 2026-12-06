-- M9 Stage 2.3: Server-side operator sessions and 4 independent tenant capability grants
CREATE TABLE IF NOT EXISTS app.operator_sessions (
    id UUID PRIMARY KEY,
    token_hash TEXT UNIQUE NOT NULL,
    actor TEXT NOT NULL DEFAULT 'operator',
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp()
);

CREATE TABLE IF NOT EXISTS app.tenant_capability_grants (
    tenant_id UUID PRIMARY KEY REFERENCES app.tenants(id) ON DELETE CASCADE,
    allow_source BOOLEAN NOT NULL DEFAULT TRUE,
    allow_destination BOOLEAN NOT NULL DEFAULT TRUE,
    allow_orders BOOLEAN NOT NULL DEFAULT FALSE,
    allow_notification BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON app.operator_sessions TO relayforge_operator;
GRANT SELECT, INSERT, UPDATE ON app.tenant_capability_grants TO relayforge_operator;
GRANT SELECT ON app.tenant_capability_grants TO relayforge_web, relayforge_worker;

ALTER TABLE app.operator_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.operator_sessions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS operator_sessions_migrator ON app.operator_sessions;
CREATE POLICY operator_sessions_migrator ON app.operator_sessions FOR ALL TO relayforge_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS operator_sessions_operator ON app.operator_sessions;
CREATE POLICY operator_sessions_operator ON app.operator_sessions FOR ALL TO relayforge_operator USING (true) WITH CHECK (true);

ALTER TABLE app.tenant_capability_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.tenant_capability_grants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_capability_grants_migrator ON app.tenant_capability_grants;
CREATE POLICY tenant_capability_grants_migrator ON app.tenant_capability_grants FOR ALL TO relayforge_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS tenant_capability_grants_operator ON app.tenant_capability_grants;
CREATE POLICY tenant_capability_grants_operator ON app.tenant_capability_grants FOR ALL TO relayforge_operator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS tenant_capability_grants_tenant_read ON app.tenant_capability_grants;
CREATE POLICY tenant_capability_grants_tenant_read ON app.tenant_capability_grants FOR SELECT TO relayforge_web, relayforge_worker USING (tenant_id = NULLIF(pg_catalog.current_setting('app.tenant_id', true), '')::uuid);
