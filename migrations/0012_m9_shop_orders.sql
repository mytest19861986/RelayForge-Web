-- M9 Stage 2.5: Multi-tenant Shop Products, Orders, Items (immutable snapshots), and History with strict RLS
CREATE TABLE IF NOT EXISTS app.shop_products (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES app.tenants(id) ON DELETE CASCADE,
    workspace_id UUID NOT NULL REFERENCES app.workspaces(id) ON DELETE CASCADE,
    sku TEXT NOT NULL,
    title TEXT NOT NULL,
    unit_price_rial BIGINT NOT NULL CHECK (unit_price_rial >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp(),
    UNIQUE (tenant_id, workspace_id, sku)
);

CREATE TABLE IF NOT EXISTS app.shop_orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES app.tenants(id) ON DELETE CASCADE,
    workspace_id UUID NOT NULL REFERENCES app.workspaces(id) ON DELETE CASCADE,
    idempotency_key TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_contact TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'PROFORMA'
        CHECK (status IN ('DRAFT', 'PROFORMA', 'RECEIPT_SUBMITTED', 'PAID', 'FULFILLED', 'CANCELLED')),
    total_amount_rial BIGINT NOT NULL CHECK (total_amount_rial >= 0),
    receipt_note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp(),
    UNIQUE (tenant_id, workspace_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS app.shop_order_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES app.tenants(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES app.shop_orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES app.shop_products(id) ON DELETE SET NULL,
    product_title_snapshot TEXT NOT NULL,
    unit_price_snapshot_rial BIGINT NOT NULL CHECK (unit_price_snapshot_rial >= 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    line_total_rial BIGINT NOT NULL CHECK (line_total_rial >= 0)
);

CREATE TABLE IF NOT EXISTS app.shop_order_history (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES app.tenants(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES app.shop_orders(id) ON DELETE CASCADE,
    from_status TEXT,
    to_status TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_shop_orders_tenant_ws ON app.shop_orders (tenant_id, workspace_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON app.shop_products, app.shop_orders TO relayforge_web, relayforge_operator;
GRANT SELECT, INSERT ON app.shop_order_items, app.shop_order_history TO relayforge_web, relayforge_operator;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['shop_products', 'shop_orders', 'shop_order_items', 'shop_order_history']
    LOOP
        EXECUTE format('ALTER TABLE app.%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('ALTER TABLE app.%I FORCE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS %I ON app.%I;', tbl || '_migrator', tbl);
        EXECUTE format('CREATE POLICY %I ON app.%I FOR ALL TO relayforge_migrator USING (true) WITH CHECK (true);', tbl || '_migrator', tbl);
        EXECUTE format('DROP POLICY IF EXISTS %I ON app.%I;', tbl || '_operator', tbl);
        EXECUTE format('CREATE POLICY %I ON app.%I FOR ALL TO relayforge_operator USING (true) WITH CHECK (true);', tbl || '_operator', tbl);
        EXECUTE format('DROP POLICY IF EXISTS %I ON app.%I;', tbl || '_tenant', tbl);
        EXECUTE format(
            'CREATE POLICY %I ON app.%I FOR ALL TO relayforge_web '
            'USING (tenant_id = NULLIF(pg_catalog.current_setting(''app.tenant_id'', true), '''')::uuid) '
            'WITH CHECK (tenant_id = NULLIF(pg_catalog.current_setting(''app.tenant_id'', true), '''')::uuid);',
            tbl || '_tenant', tbl
        );
    END LOOP;
END;
$$;
