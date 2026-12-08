/**
 * RelayForge API client (P2-NEXT-001).
 *
 * Security invariants:
 *  - credentials: "include" -> HttpOnly session cookie (__Host-rf_session) only;
 *    tokens are NEVER stored in JS: zero localStorage / sessionStorage usage.
 *  - All requests go to same-origin /api/v1/*; next.config.ts rewrites proxy
 *    them to the Django backend, so the cookie stays first-party.
 *  - Persian, human-readable error messages (401/403/422/429/5xx).
 */

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

const FA_MESSAGES: Record<number, string> = {
  401: "نشست شما معتبر نیست؛ لطفاً دوباره وارد شوید.",
  403: "دسترسی به این بخش برای حساب شما مجاز نیست.",
  404: "موردی که درخواست کردید پیدا نشد.",
  409: "درخواست با وضعیت فعلی فضای کاری سازگار نیست.",
  422: "اطلاعات ارسالی نامعتبر است؛ مقادیر فرم را بررسی کنید.",
  429: "درخواست‌های شما بیش از حد مجاز است؛ کمی صبر کنید و دوباره امتحان کنید.",
};

function messageFor(status: number): string {
  if (FA_MESSAGES[status]) return FA_MESSAGES[status];
  if (status >= 500) return "خطای غیرمنتظرهٔ سرور رخ داد؛ چند لحظه بعد دوباره تلاش کنید.";
  return "درخواست با خطا مواجه شد.";
}

/** Extract a Persian detail from Django problem JSON when present. */
async function detailOf(res: Response): Promise<string | null> {
  try {
    const body = await res.json();
    const d = body?.detail ?? body?.message ?? body?.error;
    if (typeof d === "string" && d.trim()) return d.trim();
    // ProblemDetails payload: { error: { code, message_fa, suggested_action_fa } }
    if (typeof body?.error?.message_fa === "string" && body.error.message_fa.trim()) {
      const hint = body.error.suggested_action_fa;
      return hint ? `${body.error.message_fa.trim()} — ${hint}` : body.error.message_fa.trim();
    }
    // field errors: { "email": ["..."] } -> join first few
    if (body && typeof body === "object") {
      const parts: string[] = [];
      for (const [key, val] of Object.entries(body)) {
        if (Array.isArray(val) && typeof val[0] === "string") {
          parts.push(`${key}: ${val[0]}`);
        }
        if (typeof val === "string") {
          parts.push(`${key}: ${val}`);
        }
        if (parts.length >= 3) break;
      }
      if (parts.length) return parts.join(" — ");
    }
  } catch {
    /* not JSON — fall through */
  }
  return null;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  // توکن ضدجعل برای متدهای تغییردهنده — قرارداد بک‌اند (X-CSRFToken)
  const method = (init.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    ensureCsrf();
    if (csrfToken) headers.set("X-CSRFToken", csrfToken);
  }
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
  if (!res.ok) {
    const detail = await detailOf(res);
    throw new ApiError(res.status, detail ? `${messageFor(res.status)} (${detail})` : messageFor(res.status));
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/* ---------- توکن ضدجعل (CSRF) — الگوی double-submit ----------
 * بک‌اند توکن CSRF خام را فقط در پاسخ /auth/login برمی‌گرداند و برای هر
 * متد تغییردهنده هدر X-CSRFToken می‌خواهد. این مقدار یک نانس ضدجعل است،
 * نه اعتبارنامه؛ برای مقاوم‌ماندن به refresh صفحه در یک کوکی نشستیِ
 * قابل‌خواندن توسط جاوااسکریپت (همان الگوی کوکی csrftoken خود جنگو)
 * نگه داشته می‌شود. صفر localStorage/sessionStorage؛ نشست اصلی فقط
 * در کوکی HttpOnly سرور باقی می‌ماند.
 */

const CSRF_COOKIE = "rf_csrf";
let csrfToken = "";

function readCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const row = document.cookie.split(/;\s*/).find((part) => part.startsWith(`${name}=`));
  return row ? decodeURIComponent(row.slice(name.length + 1)) : "";
}

function ensureCsrf(): void {
  if (!csrfToken) csrfToken = readCookie(CSRF_COOKIE);
}

export function setCsrfToken(token: string): void {
  csrfToken = token;
  if (typeof document === "undefined") return;
  if (token) {
    document.cookie = `${CSRF_COOKIE}=${encodeURIComponent(token)}; path=/; SameSite=Lax`;
  } else {
    document.cookie = `${CSRF_COOKIE}=; path=/; SameSite=Lax; max-age=0`;
  }
}

/* ---------- auth contracts (Django /api/v1/auth/*) ---------- */

export interface LoginInput {
  email: string;
  password: string;
  tenant_slug: string;
}

export interface RegisterInput {
  slug: string;
  display_name: string;
  owner_email: string;
  owner_password: string;
  owner_display_name: string;
}

/** POST /auth/login — shape of the Django session payload. */
export interface SessionInfo {
  tenant_id: string;
  default_workspace_id: string;
  csrf_token: string;
  /** P2-NEXT-004: نام نمایشی کاربر برای بنر «سلام، …» داشبورد */
  user_display_name?: string;
}

export async function login(input: LoginInput): Promise<SessionInfo> {
  const session = await request<SessionInfo>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
  // توکن ضدجعل این نشست را در حافظه/کوکی نانس نگه می‌داریم (نه اعتبارنامه)
  setCsrfToken(session.csrf_token);
  return session;
}

export function register(input: RegisterInput): Promise<unknown> {
  return request<unknown>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function logout(): Promise<void> {
  try {
    await request<void>("/auth/logout", { method: "POST" });
  } finally {
    setCsrfToken("");
  }
}

/* ---------- P2-NEXT-002: dashboard contracts ---------- */

export interface CursorPage<T> {
  items: T[];
  page_info: { limit: number; has_more: boolean; next_cursor: string | null };
}

export interface Workspace {
  id: string;
  slug: string;
  display_name: string;
  emergency_stop: boolean;
}

export function listWorkspaces(limit = 50): Promise<CursorPage<Workspace>> {
  return request<CursorPage<Workspace>>(`/workspaces?limit=${limit}`);
}

/** GET /workspaces/{wsId}/dashboard — کارت‌های KPI */
export interface WorkspaceDashboard {
  sources: number;
  destinations: number;
  routes: number;
  unread: number;
  active_media_jobs: number;
  emergency_stop: boolean;
  engine_status: string;
  disk_used_percent: number;
  disk_free_bytes: number;
  recent_notifications: {
    id: string;
    title_fa: string;
    body_fa: string;
    severity: string;
    is_read: boolean;
    occurrence_count: number;
  }[];
  drafts: { approval_state: string; total: number }[];
  deliveries: { status: string; total: number }[];
}

export function workspaceDashboard(wsId: string): Promise<WorkspaceDashboard> {
  return request<WorkspaceDashboard>(`/workspaces/${wsId}/dashboard`);
}

/* --- مبدا (sources) --- */

export type SourceKind =
  | "TELEGRAM_BOT_CHANNEL"
  | "TELEGRAM_DESKTOP_EXPORT"
  | "BALE_BOT_CHANNEL"
  | "MANUAL_STUDIO"
  | "RSS_FEED"
  | "WEBHOOK_INBOUND";

export interface Source {
  id: string;
  source_kind: SourceKind;
  canonical_channel_id: string;
  display_title: string;
  is_active: boolean;
  republish_rights_attested: boolean;
  last_health_status: string | null;
  last_checked_at: string | null;
  webhook_platform: string | null;
}

export interface SourceInput {
  source_kind: SourceKind;
  canonical_channel_id: string;
  display_title: string;
  secret_id?: string | null;
  webhook_platform?: "telegram" | "bale" | null;
  republish_rights_attested?: boolean;
}

export function listSources(wsId: string): Promise<CursorPage<Source>> {
  return request<CursorPage<Source>>(`/workspaces/${wsId}/sources`);
}

export function createSource(wsId: string, input: SourceInput): Promise<{ identifier?: string; id?: string; webhook_token?: string }> {
  return request<{ identifier?: string; id?: string; webhook_token?: string }>(`/workspaces/${wsId}/sources`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** PATCH /workspaces/{ws}/sources/{id} — ویرایش عنوان / حذف نرم (is_active=false) — P2-NEXT-004 */
export interface SourcePatch {
  display_title?: string;
  is_active?: boolean;
}

export function updateSource(wsId: string, sourceId: string, patch: SourcePatch): Promise<unknown> {
  return request<unknown>(`/workspaces/${wsId}/sources/${sourceId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

/* --- حساب جاری (برای نام نمایشی بنر خوش‌آمد) --- */

export interface CurrentTenant {
  id: string;
  slug: string;
  display_name: string;
  status: string;
  role: string;
}

export function currentTenant(): Promise<CurrentTenant> {
  return request<CurrentTenant>("/tenants/current");
}

/* --- مقصد (destinations) --- */

export type Platform = "TELEGRAM" | "BALE" | "EITAA" | "RUBIKA_EXPERIMENTAL" | "SOROUSH_EXPERIMENTAL";

export interface Destination {
  id: string;
  platform: Platform;
  maturity_tier: string;
  canonical_chat_id: string;
  display_name: string;
  secret_id: string;
  backlog_mode: "NEW_ONLY" | "INCLUDE_BACKLOG";
  is_enabled: boolean;
  is_archived: boolean;
  publish_verified_at: string | null;
  capabilities_json: Record<string, unknown> | null;
  brand_identity_id: string | null;
}

export interface DestinationInput {
  platform: Platform;
  display_name: string;
  canonical_chat_id: string;
  secret_id: string;
  backlog_mode?: "NEW_ONLY" | "INCLUDE_BACKLOG";
}

export function listDestinations(wsId: string): Promise<CursorPage<Destination>> {
  return request<CursorPage<Destination>>(`/workspaces/${wsId}/destinations`);
}

export function createDestination(wsId: string, input: DestinationInput): Promise<unknown> {
  return request<unknown>(`/workspaces/${wsId}/destinations`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** PATCH /workspaces/{ws}/destinations/{id} — ویرایش/حذف نرم (is_archived) + سیاست انتشار (P2-NEXT-005) */
export interface QuietHours {
  enabled: boolean;
  start: string;
  end: string;
}

export interface DestinationPatch {
  display_name?: string;
  backlog_mode?: "NEW_ONLY" | "INCLUDE_BACKLOG";
  is_enabled?: boolean;
  is_archived?: boolean;
  /** P2-NEXT-005: فاصلهٔ انتشار این مقصد به دقیقه (۰ = بلافاصله) */
  publish_interval_minutes?: number;
  /** P2-NEXT-005: ساعات سکوت — نگه‌داشتن پیام‌ها در صف در ساعات شب */
  quiet_hours?: QuietHours;
  /** P2-NEXT-005: سقف ارسال روزانهٔ این مقصد (۰ = بدون سقف) */
  daily_send_cap?: number;
}

export function updateDestination(wsId: string, destId: string, patch: DestinationPatch): Promise<unknown> {
  return request<unknown>(`/workspaces/${wsId}/destinations/${destId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

/* --- عملیات عملیاتی هر مقصد — P2-NEXT-005 --- */

/** GET /workspaces/{ws}/destinations/queue-counts — شمارندهٔ زندهٔ صف هر مقصد */
export interface DestinationQueueCount {
  destination_id: string;
  queued: number;
}

export function destinationQueueCounts(wsId: string): Promise<{ items: DestinationQueueCount[] }> {
  return request<{ items: DestinationQueueCount[] }>(`/workspaces/${wsId}/destinations/queue-counts`);
}

/** POST .../purge-queue — لغو همهٔ پیام‌های در انتظار این مقصد */
export function purgeDestinationQueue(
  wsId: string,
  destId: string,
): Promise<{ identifier: string; cancelled_count: number }> {
  return request<{ identifier: string; cancelled_count: number }>(
    `/workspaces/${wsId}/destinations/${destId}/purge-queue`,
    { method: "POST" },
  );
}

/** POST .../test-connection — تست سلامت توکن و اتصال مقصد */
export function testDestinationConnection(
  wsId: string,
  destId: string,
): Promise<{ identifier: string; status: string; publish_verified: boolean }> {
  return request<{ identifier: string; status: string; publish_verified: boolean }>(
    `/workspaces/${wsId}/destinations/${destId}/test-connection`,
    { method: "POST" },
  );
}

/** POST .../test-publish — ارسال پیام آزمایشی (با کلید ایدمپوتنت یکتا برای هر کلیک) */
export function testDestinationPublish(
  wsId: string,
  destId: string,
  text: string,
): Promise<{ identifier: string; remote_message_id: string; publish_verified: boolean }> {
  return request<{ identifier: string; remote_message_id: string; publish_verified: boolean }>(
    `/workspaces/${wsId}/destinations/${destId}/test-publish`,
    {
      method: "POST",
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ text, explicit_user_confirmation: true }),
    },
  );
}

/* --- گاوصندوق امن (secrets) — P2-NEXT-003 --- */

export type SecretKind =
  | "TELEGRAM_BOT_TOKEN"
  | "BALE_BOT_TOKEN"
  | "EITAA_API_TOKEN"
  | "RUBIKA_BOT_TOKEN"
  | "SOROUSH_BOT_TOKEN"
  | "OPENAI_API_KEY"
  | "GEMINI_API_KEY"
  | "MEDIA_SEARCH_API_KEY"
  | "WEBHOOK_SIGNING_SECRET";

export interface VaultSecret {
  id: string;
  secret_kind: SecretKind;
  label: string;
  masked_hint: string;
}

export function listSecrets(wsId: string): Promise<CursorPage<VaultSecret>> {
  return request<CursorPage<VaultSecret>>(`/workspaces/${wsId}/security/secrets`);
}

/** POST /security/secrets — ذخیرهٔ رمزنگاری‌شدهٔ اعتبارنامه؛ مقدار خام هرگز در JS ذخیره نمی‌شود. */
export function createSecret(
  wsId: string,
  secret_kind: SecretKind,
  label: string,
  raw_secret: string,
): Promise<VaultSecret> {
  return request<VaultSecret>(`/workspaces/${wsId}/security/secrets`, {
    method: "POST",
    body: JSON.stringify({ secret_kind, label, raw_secret }),
  });
}

/* --- مسیرها (routes) --- */

export interface Route {
  id: string;
  slug: string;
  display_name: string;
  route_mode: "COPY" | "RULES" | "AI" | "HYBRID";
  automation_level: string;
  is_enabled: boolean;
  active_policy_revision: number;
  daily_post_cap: number;
}

export interface RouteInput {
  slug: string;
  display_name: string;
  route_mode?: "COPY" | "RULES" | "AI" | "HYBRID";
  automation_level?: string;
  source_ids: string[];
  destination_ids: string[];
  filter_ast?: Record<string, unknown>;
  transform_rules?: Record<string, unknown>;
  fallback_policy?: string;
  daily_post_cap?: number;
}

export function listRoutes(wsId: string): Promise<CursorPage<Route>> {
  return request<CursorPage<Route>>(`/workspaces/${wsId}/routes`);
}

export function createRoute(wsId: string, input: RouteInput): Promise<unknown> {
  return request<unknown>(`/workspaces/${wsId}/routes`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** PATCH /workspaces/{ws}/routes/{id} — روشن/خاموش و ویرایش مسیر */
export interface RoutePatch {
  display_name?: string;
  is_enabled?: boolean;
  policy?: RouteInput;
}

export function updateRoute(wsId: string, routeId: string, patch: RoutePatch): Promise<unknown> {
  return request<unknown>(`/workspaces/${wsId}/routes/${routeId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

/* --- گزارش اجرای خودکار (برای لاگ و وضعیت ارسال) --- */

export interface AutomatedRun {
  created_at: string;
  run: Record<string, unknown>;
  delivery_tasks: {
    id: string;
    status: string;
    remote_message_id: string | null;
    /** P2-NEXT-005: برای فیلتر لاگ بر اساس مقصد */
    destination_id: string | null;
  }[];
}

export function automatedRuns(wsId: string): Promise<{ items: AutomatedRun[] }> {
  return request<{ items: AutomatedRun[] }>(`/workspaces/${wsId}/reports/automated-runs`);
}

/* --- تیکت‌های پشتیبانی (کاربر) --- */

export type TicketStatus = "OPEN" | "IN_PROGRESS" | "WAITING_CUSTOMER" | "CLOSED";

export interface Ticket {
  id: string;
  subject: string;
  status: TicketStatus;
  created_at: string;
  updated_at: string;
}

export interface TicketMessage {
  id: string;
  author_role: "USER" | "OPERATOR";
  author_label: string;
  body_text: string;
  created_at: string;
}

export function listTickets(wsId: string): Promise<{ items: Ticket[] }> {
  return request<{ items: Ticket[] }>(`/workspaces/${wsId}/tickets`);
}

export function getTicket(wsId: string, ticketId: string): Promise<Ticket & { messages: TicketMessage[] }> {
  return request<Ticket & { messages: TicketMessage[] }>(`/workspaces/${wsId}/tickets/${ticketId}`);
}

export function createTicket(wsId: string, subject: string, message: string): Promise<unknown> {
  return request<unknown>(`/workspaces/${wsId}/tickets`, {
    method: "POST",
    body: JSON.stringify({ subject, message }),
  });
}

export function replyTicket(wsId: string, ticketId: string, message: string): Promise<unknown> {
  return request<unknown>(`/workspaces/${wsId}/tickets/${ticketId}/messages`, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

/* --- فروشگاه/سفارش‌ها (کاربر) --- */

export interface ShopOrder {
  id: string;
  customer_name: string;
  customer_contact: string;
  status: string;
  total_amount_rial: number;
  receipt_note: string | null;
  created_at: string;
  updated_at: string;
}

export function listOrders(wsId: string): Promise<{ items: ShopOrder[] }> {
  return request<{ items: ShopOrder[] }>(`/workspaces/${wsId}/shop/orders`);
}

/* --- اعلان‌ها (کاربر) --- */

export interface Notification {
  id: string;
  severity: string;
  title_fa: string;
  body_fa: string;
  is_read: boolean;
  occurrence_count: number;
  last_seen_at: string;
}

export function listNotifications(wsId: string, limit = 50): Promise<{ items: Notification[]; next_cursor: string | null }> {
  return request<{ items: Notification[]; next_cursor: string | null }>(
    `/workspaces/${wsId}/notifications?limit=${limit}`,
  );
}

export function markNotificationRead(wsId: string, notificationId: string): Promise<unknown> {
  return request<unknown>(`/workspaces/${wsId}/notifications/${notificationId}/read`, {
    method: "POST",
  });
}

/* ---------- اپراتور / سوپرادمین ---------- */

export function operatorLogin(token: string): Promise<unknown> {
  return request<unknown>("/operator/login", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export function operatorLogout(): Promise<unknown> {
  return request<unknown>("/operator/logout", { method: "POST" });
}

export interface OperatorTenant {
  id: string;
  slug: string;
  display_name: string;
  status: string;
  created_at: string;
  daily_max_cost_micros: number | null;
  monthly_max_cost_micros: number | null;
  grants: {
    allow_source: boolean;
    allow_destination: boolean;
    allow_orders: boolean;
    allow_notification: boolean;
  };
}

export function operatorTenants(q = "", limit = 50): Promise<CursorPage<OperatorTenant>> {
  return request<CursorPage<OperatorTenant>>(`/operator/tenants?q=${encodeURIComponent(q)}&limit=${limit}`);
}

export interface ProvisionInput {
  slug: string;
  display_name: string;
  owner_email: string;
  owner_password: string;
  owner_display_name: string;
}

export function operatorProvision(input: ProvisionInput): Promise<unknown> {
  return request<unknown>("/operator/tenants", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export interface GrantsInput {
  allow_source: boolean;
  allow_destination: boolean;
  allow_orders: boolean;
  allow_notification: boolean;
}

export function operatorUpdateGrants(tenantId: string, grants: GrantsInput): Promise<unknown> {
  return request<unknown>(`/operator/tenants/${tenantId}/grants`, {
    method: "PUT",
    body: JSON.stringify(grants),
  });
}

export function operatorUpdatePlanQuotas(
  tenantId: string,
  daily: number,
  monthly: number,
): Promise<unknown> {
  return request<unknown>(`/operator/tenants/${tenantId}/plan-quotas`, {
    method: "PUT",
    body: JSON.stringify({
      daily_max_cost_micros: daily,
      monthly_max_cost_micros: monthly,
    }),
  });
}

/* --- تیکت‌های اپراتور --- */

export interface OperatorTicket {
  id: string;
  tenant_id: string;
  workspace_id: string;
  subject: string;
  status: TicketStatus;
  created_at: string;
  updated_at: string;
  tenant_slug: string;
  tenant_name: string;
  messages?: TicketMessage[];
}

export function operatorListTickets(status = ""): Promise<{ items: OperatorTicket[] }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return request<{ items: OperatorTicket[] }>(`/operator/tickets${qs}`);
}

export function operatorGetTicket(ticketId: string): Promise<OperatorTicket> {
  return request<OperatorTicket>(`/operator/tickets/${ticketId}`);
}

export function operatorReplyTicket(
  ticketId: string,
  message: string,
  status?: TicketStatus,
): Promise<unknown> {
  return request<unknown>(`/operator/tickets/${ticketId}/reply`, {
    method: "POST",
    body: JSON.stringify({ message, status }),
  });
}

export function operatorSetTicketStatus(ticketId: string, status: TicketStatus): Promise<unknown> {
  return request<unknown>(`/operator/tickets/${ticketId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

/* --- دفتر ممیزی (Audit Log) --- */

export interface AuditEvent {
  id: string;
  action_code: string;
  target_type: string;
  target_id: string;
  actor_role: string;
  created_at: string;
  details_safe_json: Record<string, unknown> | null;
}

export function listAuditEvents(wsId: string, limit = 50): Promise<{ items: AuditEvent[]; next_cursor: string | null }> {
  return request<{ items: AuditEvent[]; next_cursor: string | null }>(
    `/workspaces/${wsId}/audit-events?limit=${limit}`,
  );
}
