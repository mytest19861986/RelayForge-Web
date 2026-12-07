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
}

export function login(input: LoginInput): Promise<SessionInfo> {
  return request<SessionInfo>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function register(input: RegisterInput): Promise<unknown> {
  return request<unknown>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function logout(): Promise<void> {
  return request<void>("/auth/logout", { method: "POST" });
}
