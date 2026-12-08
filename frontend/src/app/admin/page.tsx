"use client";

/**
 * پنل سوپرادمین / اپراتور همه‌جانبهٔ رله‌فورج (P2-NEXT-002).
 * - نمای کلی سیستم با KPI (کل کاربران، تیکت‌های باز، وضعیت مجوزها)
 * - مدیریت کاربران: جستجو، ساخت کاربر جدید، ویرایش پلن/سهمیه، ۴ مجوز مستقل با دلیل ممیزی
 * - مدیریت تیکت‌های پشتیبانی (پاسخ/بستن) + دفتر ممیزی
 * نشست فقط کوکی HttpOnly اپراتور؛ بدون localStorage.
 */

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  LifeBuoy,
  ScrollText,
  Search,
  Plus,
  ShieldCheck,
  Send,
  Check,
  Lock,
} from "lucide-react";
import { DashboardShell, DataTable, EmptyState, StatusChip, KpiCard, type NavItem } from "@/lib/dash";
import {
  ApiError,
  operatorTenants,
  operatorProvision,
  operatorUpdateGrants,
  operatorUpdatePlanQuotas,
  operatorListTickets,
  operatorGetTicket,
  operatorReplyTicket,
  operatorLogout,
  listAuditEvents,
  listWorkspaces,
  type OperatorTenant,
  type OperatorTicket,
  type AuditEvent,
} from "@/lib/api";

type Section = "overview" | "users" | "tickets" | "audit";

const SECTION_FA: Record<Section, string> = {
  overview: "نمای کلی",
  users: "مدیریت کاربران",
  tickets: "تیکت‌های پشتیبانی",
  audit: "دفتر ممیزی",
};

const GRANTS_FA: { key: keyof OperatorTenant["grants"]; label: string; hint: string }[] = [
  { key: "allow_source", label: "منبع", hint: "اجازهٔ تعریف مبدا" },
  { key: "allow_destination", label: "مقصد", hint: "اجازهٔ تعریف مقصد" },
  { key: "allow_orders", label: "سفارش‌ها", hint: "دسترسی فروشگاه" },
  { key: "allow_notification", label: "اعلان‌ها", hint: "دریافت اعلان" },
];

function fa(n: number): string {
  return n.toLocaleString("fa-IR");
}

/** نمایش مبلغ میکرو-ریال به ریال خوانا */
function microsToRial(micros: number | null): string {
  if (micros === null) return "تعیین‌نشده";
  return fa(Math.round(micros / 1_000_000));
}

function AdminBody() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialSection: Section =
    tabParam === "users" || tabParam === "tickets" || tabParam === "audit" ? tabParam : "overview";
  const [section, setSection] = useState<Section>(initialSection);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "users" || t === "tickets" || t === "audit") setSection(t);
    else setSection("overview");
  }, [searchParams]);
  const [tenants, setTenants] = useState<OperatorTenant[]>([]);
  const [query, setQuery] = useState("");
  const [tickets, setTickets] = useState<OperatorTicket[]>([]);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);

  // کاربر در حال ویرایش (مجوزها/سهمیه)
  const [editing, setEditing] = useState<OperatorTenant | null>(null);
  const [grantDraft, setGrantDraft] = useState<OperatorTenant["grants"] | null>(null);
  const [grantReason, setGrantReason] = useState("");
  const [quotaDaily, setQuotaDaily] = useState("");
  const [quotaMonthly, setQuotaMonthly] = useState("");
  // ساخت کاربر جدید
  const [newUser, setNewUser] = useState({ slug: "", display_name: "", owner_email: "", owner_password: "", owner_display_name: "" });
  const [newUserOpen, setNewUserOpen] = useState(false);
  // تیکت انتخاب‌شده
  const [ticket, setTicket] = useState<OperatorTicket | null>(null);
  const [ticketReply, setTicketReply] = useState("");

  const reloadTenants = (q = query) => {
    operatorTenants(q)
      .then((p) => {
        setTenants(p.items);
        setNeedLogin(false);
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) setNeedLogin(true);
        else setErr(e instanceof ApiError ? e.message : "خطا در فهرست کاربران");
      });
  };

  useEffect(() => {
    setErr("");
    reloadTenants();
    operatorListTickets()
      .then((r) => setTickets(r.items))
      .catch(() => undefined);
    // دفتر ممیزی بر فضای کاری اول (اگر در دسترس باشد)
    listWorkspaces(1)
      .then((p) => (p.items[0] ? listAuditEvents(p.items[0].id) : null))
      .then((r) => r && setAudit(r.items))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openEdit = (t: OperatorTenant) => {
    setEditing(t);
    setGrantDraft({ ...t.grants });
    setGrantReason("");
    setQuotaDaily(t.daily_max_cost_micros !== null ? String(Math.round(t.daily_max_cost_micros / 1_000_000)) : "");
    setQuotaMonthly(t.monthly_max_cost_micros !== null ? String(Math.round(t.monthly_max_cost_micros / 1_000_000)) : "");
  };

  const saveGrants = async () => {
    if (!editing || !grantDraft || !grantReason.trim()) return;
    setBusy(true);
    setErr("");
    try {
      await operatorUpdateGrants(editing.id, grantDraft);
      reloadTenants();
      setEditing(null);
      setGrantDraft(null);
      setGrantReason("");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "خطا در ذخیرهٔ مجوزها");
    } finally {
      setBusy(false);
    }
  };

  const saveQuotas = async () => {
    if (!editing) return;
    setBusy(true);
    setErr("");
    try {
      const daily = Math.round(parseFloat(quotaDaily || "0") * 1_000_000);
      const monthly = Math.round(parseFloat(quotaMonthly || "0") * 1_000_000);
      await operatorUpdatePlanQuotas(editing.id, daily, monthly);
      reloadTenants();
      setEditing(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "خطا در ذخیرهٔ سهمیه");
    } finally {
      setBusy(false);
    }
  };

  const createNewUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await operatorProvision(newUser);
      setNewUserOpen(false);
      setNewUser({ slug: "", display_name: "", owner_email: "", owner_password: "", owner_display_name: "" });
      reloadTenants();
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "خطا در ساخت کاربر");
    } finally {
      setBusy(false);
    }
  };

  const openTicket = (id: string) => {
    operatorGetTicket(id)
      .then(setTicket)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "خطا در باز کردن تیکت"));
  };

  const replyToTicket = async (close = false) => {
    if (!ticket || !ticketReply.trim()) return;
    setBusy(true);
    try {
      await operatorReplyTicket(ticket.id, ticketReply.trim(), close ? "CLOSED" : "WAITING_CUSTOMER");
      setTicketReply("");
      const t = await operatorGetTicket(ticket.id);
      setTicket(t);
      const r = await operatorListTickets();
      setTickets(r.items);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "خطا در پاسخ تیکت");
    } finally {
      setBusy(false);
    }
  };

  const nav: NavItem[] = [
    { href: "/admin", label: "نمای کلی", icon: LayoutDashboard },
    { href: "/admin?tab=users", label: "مدیریت کاربران", icon: Users },
    { href: "/admin?tab=tickets", label: "تیکت‌های پشتیبانی", icon: LifeBuoy },
    { href: "/admin?tab=audit", label: "دفتر ممیزی", icon: ScrollText },
  ];
  const bottomNav: NavItem[] = [
    { href: "/admin", label: "خانه", icon: LayoutDashboard },
    { href: "/admin?tab=users", label: "کاربران", icon: Users },
    { href: "/admin?tab=tickets", label: "تیکت‌ها", icon: LifeBuoy },
    { href: "/admin?tab=audit", label: "ممیزی", icon: ScrollText },
    { href: "/admin", label: "بیشتر", icon: ShieldCheck },
  ];

  if (needLogin) {
    return (
      <EmptyState
        text="نشست اپراتور معتبر نیست؛ لطفاً دوباره وارد شوید."
        action={
          <a href="/admin/login" className="rounded-lg bg-rose px-4 py-2 text-xs font-bold text-dashBg">
            ورود اپراتور
          </a>
        }
      />
    );
  }

  const openTickets = tickets.filter((t) => t.status !== "CLOSED").length;
  const sourceGranted = tenants.filter((t) => t.grants.allow_source).length;
  const destGranted = tenants.filter((t) => t.grants.allow_destination).length;
  const ordersGranted = tenants.filter((t) => t.grants.allow_orders).length;
  const notifGranted = tenants.filter((t) => t.grants.allow_notification).length;

  const activeSection = section;

  return (
    <DashboardShell
      nav={nav}
      brand={{ title: "رله‌فورج", subtitle: "پنل اپراتور" }}
      bottomNav={bottomNav}
      footerAction={{
        label: "خروج اپراتور",
        onClick: () => {
          operatorLogout()
            .catch(() => undefined)
            .finally(() => router.push("/admin/login"));
        },
      }}
    >
      {/* تب‌بخش‌های موبایل */}
      <div className="mb-6 flex gap-1.5 overflow-x-auto rounded-xl border border-dashLine bg-dashSurface p-1.5 lg:hidden">
        {(Object.keys(SECTION_FA) as Section[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSection(s)}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold ${
              activeSection === s ? "bg-lavender/15 text-lavender" : "text-dashMuted"
            }`}
          >
            {SECTION_FA[s]}
          </button>
        ))}
      </div>

      {err ? <p className="mb-4 rounded-lg bg-rose/10 px-3 py-2 text-xs font-semibold text-rose">{err}</p> : null}

      {/* ---------- نمای کلی ---------- */}
      {activeSection === "overview" ? (
        <div className="space-y-6">
          <div>
            <h1 className="text-lg font-bold">نمای کلی سیستم</h1>
            <p className="mt-1 text-xs text-dashMuted">آمار کل سامانه برای اپراتور</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <KpiCard value={fa(tenants.length)} label="کل کاربران" tone="accent" />
            <KpiCard value={fa(openTickets)} label="تیکت‌های باز" tone="warn" />
            <KpiCard value={fa(sourceGranted)} label="مجوز منبع فعال" tone="info" />
            <KpiCard value={fa(destGranted)} label="مجوز مقصد فعال" tone="ok" />
            <KpiCard value={fa(ordersGranted)} label="مجوز سفارش‌ها" tone="dark" />
            <KpiCard value={fa(notifGranted)} label="مجوز اعلان‌ها" tone="info" />
          </div>
          <section>
            <h2 className="text-base font-bold">تیکت‌های اخیر</h2>
            <div className="mt-4">
              {tickets.length === 0 ? (
                <EmptyState text="تیکتی ثبت نشده است." />
              ) : (
                <DataTable columns={["موضوع", "حساب کاربری", "وضعیت", "آخرین تغییر"]}>
                  {tickets.slice(0, 6).map((t) => (
                    <tr key={t.id} className="cursor-pointer transition hover:bg-dashSurface2" onClick={() => { setSection("tickets"); openTicket(t.id); }}>
                      <td className="px-4 py-3 font-semibold">{t.subject}</td>
                      <td className="px-4 py-3 text-xs text-dashMuted">{t.tenant_name}</td>
                      <td className="px-4 py-3"><StatusChip status={t.status} /></td>
                      <td className="px-4 py-3 text-xs text-dashMuted">{new Date(t.updated_at).toLocaleDateString("fa-IR")}</td>
                    </tr>
                  ))}
                </DataTable>
              )}
            </div>
          </section>
        </div>
      ) : null}

      {/* ---------- مدیریت کاربران ---------- */}
      {activeSection === "users" ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold">مدیریت کاربران</h1>
              <p className="mt-1 text-xs text-dashMuted">جستجو، ساخت، ویرایش پلن و کنترل ۴ مجوز مستقل</p>
            </div>
            <button
              type="button"
              onClick={() => setNewUserOpen((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg bg-rose px-4 py-2.5 text-xs font-bold text-dashBg"
            >
              <Plus className="size-4" aria-hidden /> ساخت کاربر جدید
            </button>
          </div>

          {newUserOpen ? (
            <form onSubmit={createNewUser} className="grid gap-3 rounded-xl border border-dashLine bg-dashSurface p-4 sm:grid-cols-2">
              <input value={newUser.slug} onChange={(e) => setNewUser({ ...newUser, slug: e.target.value })} required placeholder="نامک حساب (slug)" className="rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3 py-2.5 text-xs" />
              <input value={newUser.display_name} onChange={(e) => setNewUser({ ...newUser, display_name: e.target.value })} required placeholder="نام نمایشی حساب" className="rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3 py-2.5 text-xs" />
              <input value={newUser.owner_email} onChange={(e) => setNewUser({ ...newUser, owner_email: e.target.value })} required type="email" placeholder="ایمیل مالک" className="rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3 py-2.5 text-xs" />
              <input value={newUser.owner_password} onChange={(e) => setNewUser({ ...newUser, owner_password: e.target.value })} required type="password" minLength={8} placeholder="رمز عبور مالک (حداقل ۸ نویسه)" className="rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3 py-2.5 text-xs" />
              <input value={newUser.owner_display_name} onChange={(e) => setNewUser({ ...newUser, owner_display_name: e.target.value })} required placeholder="نام کامل مالک" className="rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3 py-2.5 text-xs sm:col-span-2" />
              <button type="submit" disabled={busy} className="rounded-lg bg-rose px-4 py-2.5 text-xs font-bold text-dashBg disabled:opacity-60 sm:col-span-2 sm:w-fit">
                ثبت کاربر جدید
              </button>
            </form>
          ) : null}

          <div className="flex items-center gap-2 rounded-xl border border-dashLine bg-dashSurface px-4 py-3">
            <Search className="size-4 shrink-0 text-dashMuted" aria-hidden />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                reloadTenants(e.target.value);
              }}
              placeholder="جستجو بر اساس نامک یا نام نمایشی…"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </div>

          {tenants.length === 0 ? (
            <EmptyState text="کاربری با این مشخصات پیدا نشد." />
          ) : (
            <DataTable columns={["حساب کاربری", "نامک", "وضعیت", "مجوزها", "سهمیهٔ ماهانه", ""]}>
              {tenants.map((t) => (
                <tr key={t.id} className="transition hover:bg-dashSurface2">
                  <td className="px-4 py-3 font-semibold">{t.display_name}</td>
                  <td className="px-4 py-3 text-xs text-dashMuted">{t.slug}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold ${t.status === "ACTIVE" ? "bg-mint/10 text-mint" : "bg-lemon/10 text-lemon"}`}>
                      {t.status === "ACTIVE" ? "فعال" : t.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap gap-1">
                      {GRANTS_FA.map((g) => (
                        <span
                          key={g.key}
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            t.grants[g.key] ? "bg-mint/10 text-mint" : "bg-dashSurface2 text-dashMuted line-through"
                          }`}
                          title={g.hint}
                        >
                          {g.label}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums">{microsToRial(t.monthly_max_cost_micros)} ریال</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openEdit(t)}
                      className="rounded-lg bg-dashSurface2 px-3 py-1.5 text-[11px] font-semibold text-dashInk hover:bg-dashSurfaceHover"
                    >
                      ویرایش
                    </button>
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </div>
      ) : null}

      {/* ---------- تیکت‌های پشتیبانی ---------- */}
      {activeSection === "tickets" ? (
        <div className="space-y-6">
          <div>
            <h1 className="text-lg font-bold">تیکت‌های پشتیبانی</h1>
            <p className="mt-1 text-xs text-dashMuted">پاسخ به کاربران و بستن تیکت‌ها</p>
          </div>
          {tickets.length === 0 ? (
            <EmptyState text="تیکتی ثبت نشده است." />
          ) : (
            <DataTable columns={["موضوع", "حساب کاربری", "وضعیت", "آخرین تغییر", ""]}>
              {tickets.map((t) => (
                <tr key={t.id} className="cursor-pointer transition hover:bg-dashSurface2" onClick={() => openTicket(t.id)}>
                  <td className="px-4 py-3 font-semibold">{t.subject}</td>
                  <td className="px-4 py-3 text-xs text-dashMuted">{t.tenant_name}</td>
                  <td className="px-4 py-3"><StatusChip status={t.status} /></td>
                  <td className="px-4 py-3 text-xs text-dashMuted">{new Date(t.updated_at).toLocaleDateString("fa-IR")}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-rose">مشاهده ←</td>
                </tr>
              ))}
            </DataTable>
          )}
          {ticket ? (
            <section className="rounded-xl border border-dashLine bg-dashSurface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold">{ticket.subject}</h2>
                <StatusChip status={ticket.status} />
              </div>
              <p className="mt-1 text-xs text-dashMuted">حساب: {ticket.tenant_name} ({ticket.tenant_slug})</p>
              <div className="mt-4 space-y-3">
                {(ticket.messages ?? []).map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-6 ${
                      m.author_role === "OPERATOR" ? "ms-auto bg-lavender/15" : "bg-dashSurface2"
                    }`}
                  >
                    <p className={`mb-1 text-[10px] font-bold ${m.author_role === "OPERATOR" ? "text-rose" : "text-dashInfo"}`}>
                      {m.author_role === "OPERATOR" ? "اپراتور" : "کاربر"} — {m.author_label}
                    </p>
                    <p className="whitespace-pre-wrap">{m.body_text}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-col gap-2 border-t border-dashLine pt-4 sm:flex-row">
                <textarea
                  value={ticketReply}
                  onChange={(e) => setTicketReply(e.target.value)}
                  placeholder="پاسخ اپراتور…"
                  rows={2}
                  className="min-w-0 flex-1 rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3.5 py-2.5 text-sm outline-none focus:border-lavender"
                />
                <div className="flex gap-2 sm:flex-col">
                  <button
                    type="button"
                    onClick={() => void replyToTicket(false)}
                    disabled={busy || !ticketReply.trim()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose px-4 py-2.5 text-xs font-bold text-dashBg disabled:opacity-50"
                  >
                    <Send className="size-4" aria-hidden /> ارسال پاسخ
                  </button>
                  <button
                    type="button"
                    onClick={() => void replyToTicket(true)}
                    disabled={busy || !ticketReply.trim()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-dashLine px-4 py-2.5 text-xs font-bold text-dashInk disabled:opacity-50"
                  >
                    <Lock className="size-4" aria-hidden /> پاسخ و بستن
                  </button>
                </div>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {/* ---------- دفتر ممیزی ---------- */}
      {activeSection === "audit" ? (
        <div className="space-y-6">
          <div>
            <h1 className="text-lg font-bold">دفتر ممیزی</h1>
            <p className="mt-1 text-xs text-dashMuted">رویدادهای ثبت‌شدهٔ حسابرسی سامانه</p>
          </div>
          {audit.length === 0 ? (
            <EmptyState text="رویداد ممیزی‌ای برای نمایش وجود ندارد." />
          ) : (
            <DataTable columns={["رویداد", "نوع هدف", "نقش کنشگر", "زمان"]}>
              {audit.map((a) => (
                <tr key={a.id} className="transition hover:bg-dashSurface2">
                  <td className="px-4 py-3 font-semibold">{a.action_code}</td>
                  <td className="px-4 py-3 text-xs text-dashMuted">{a.target_type}</td>
                  <td className="px-4 py-3 text-xs text-dashMuted">{a.actor_role}</td>
                  <td className="px-4 py-3 text-xs text-dashMuted">{new Date(a.created_at).toLocaleString("fa-IR")}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </div>
      ) : null}

      {/* ---------- مودال ویرایش کاربر (مجوزها + سهمیه) ---------- */}
      {editing && grantDraft ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6" onClick={() => setEditing(null)}>
          <div
            className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-dashLine bg-dashSurface p-5 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">ویرایش: {editing.display_name}</h2>
                <p className="mt-0.5 text-xs text-dashMuted">{editing.slug}</p>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="rounded-lg p-1.5 text-dashMuted" aria-label="بستن">
                ✕
              </button>
            </div>

            {/* ۴ مجوز مستقل با سوئیچ لمسی ۴۴px */}
            <div className="mt-5 space-y-2">
              <p className="text-[11px] font-bold text-dashMuted">مجوزهای مستقل</p>
              {GRANTS_FA.map((g) => (
                <label key={g.key} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashLine px-3 py-2">
                  <span>
                    <span className="block text-xs font-semibold">{g.label}</span>
                    <span className="block text-[10px] text-dashMuted">{g.hint}</span>
                  </span>
                  <span className="relative inline-flex">
                    <input
                      type="checkbox"
                      checked={grantDraft[g.key]}
                      onChange={(e) => setGrantDraft({ ...grantDraft, [g.key]: e.target.checked })}
                      className="peer sr-only"
                    />
                    <span className="block h-6 w-11 rounded-full bg-dashLine transition peer-checked:bg-dashOk" aria-hidden />
                    <span className="absolute inset-y-0 right-1 block size-4 self-center rounded-full bg-white transition peer-checked:right-6" aria-hidden />
                  </span>
                </label>
              ))}
            </div>

            {/* دلیل ممیزی */}
            <label className="mt-4 block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">دلیل تغییر (برای دفتر ممیزی)</span>
              <textarea
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                rows={2}
                placeholder="مثلاً: درخواست کاربر در تیکت #۱۲۳"
                className="w-full rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3 py-2.5 text-xs outline-none focus:border-lavender"
              />
            </label>

            <button
              type="button"
              onClick={() => void saveGrants()}
              disabled={busy || !grantReason.trim()}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-rose px-4 py-2.5 text-xs font-bold text-dashBg disabled:opacity-50"
            >
              <Check className="size-4" aria-hidden /> ذخیرهٔ مجوزها
            </button>

            {/* پلن/سهمیه‌ها */}
            <div className="mt-6 border-t border-dashLine pt-5">
              <p className="text-[11px] font-bold text-dashMuted">پلن و سهمیهٔ هزینه (ریال)</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[10px] text-dashMuted">سقف روزانه</span>
                  <input value={quotaDaily} onChange={(e) => setQuotaDaily(e.target.value)} inputMode="numeric" placeholder="ریال" className="w-full rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3 py-2 text-xs outline-none focus:border-lavender" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] text-dashMuted">سقف ماهانه</span>
                  <input value={quotaMonthly} onChange={(e) => setQuotaMonthly(e.target.value)} inputMode="numeric" placeholder="ریال" className="w-full rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3 py-2 text-xs outline-none focus:border-lavender" />
                </label>
              </div>
              <button
                type="button"
                onClick={() => void saveQuotas()}
                disabled={busy}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose/40 px-4 py-2.5 text-xs font-bold text-rose disabled:opacity-50"
              >
                ذخیرهٔ سهمیه‌ها
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-dashMuted">در حال بارگذاری…</p>}>
      <AdminBody />
    </Suspense>
  );
}
