"use client";

/**
 * داشبورد کاربر رله‌فورج (P2-NEXT-002 → 004).
 * P2-NEXT-004: تم تاریک پاستلی مطابق مرجع — بنر «سلام، [نام کاربر]» با رنگ
 * Mint، ردیف ۴ کارت KPI با گرادیانت مورب ۱۴۵ درجه، بدنهٔ ۲ ستونهٔ نامتقارن
 * (ستون اصلی + ستون ویجت‌ها)؛ به‌علاوهٔ زیرمنوهای «ارسال پیام‌ها» (?view=).
 * همهٔ داده‌ها از API واقعی /api/v1/workspaces/... خوانده می‌شوند؛ نشست فقط
 * کوکی HttpOnly.
 */

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  LifeBuoy,
  ShoppingBag,
  Bell,
  Send,
  Radio,
  Zap,
  Activity,
  AlertCircle,
  ArrowLeftRight,
} from "lucide-react";
import { DashboardShell, KpiCard, EmptyState, type NavItem, type IconTone } from "@/lib/dash";
import {
  ApiError,
  listWorkspaces,
  workspaceDashboard,
  listNotifications,
  markNotificationRead,
  currentTenant,
  type Notification,
  type WorkspaceDashboard,
} from "@/lib/api";
import { SourcesView, DestinationsView } from "./messaging";
import { FormattingView, AiStudioView, LogsView } from "./messaging-extra";

function DashHome({ wsId }: { wsId: string }) {
  const [kpis, setKpis] = useState<WorkspaceDashboard | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [err, setErr] = useState("");
  const [userName, setUserName] = useState("");

  useEffect(() => {
    let alive = true;
    setErr("");
    workspaceDashboard(wsId)
      .then((d) => alive && setKpis(d))
      .catch((e) => alive && setErr(e instanceof ApiError ? e.message : "خطا در بارگذاری نمای کلی"));
    listNotifications(wsId)
      .then((n) => alive && setNotifications(n.items))
      .catch(() => undefined);
    currentTenant()
      .then((t) => alive && setUserName(t.display_name))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [wsId]);

  if (err) {
    return <EmptyState text={err} />;
  }
  if (!kpis) {
    return <EmptyState text="در حال بارگذاری نمای کلی…" />;
  }

  return (
    <div className="space-y-5">
      {/* بنر خوش‌آمد کشیده — «سلام، [نام کاربر]» با رنگ Mint مطابق مرجع */}
      <section className="dash-banner px-5 py-5 sm:px-6">
        <h1 className="text-lg font-bold sm:text-xl">
          <span className="text-mint">سلام، {userName || "کاربر رله‌فورج"}</span>
        </h1>
        <p className="mt-1.5 text-xs leading-5 text-dashMuted">
          خلاصهٔ وضعیت فضای کاری شما امروز — مبداها، مقصدها و مسیرهای فعال.
        </p>
      </section>

      {/* ردیف ۴ کارت KPI با گرادیانت مورب ۱۴۵ درجهٔ پاستلی */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard value={kpis.sources} label="مبدا فعال" tone="lemon" />
        <KpiCard value={kpis.destinations} label="مقصد فعال" tone="mint" />
        <KpiCard
          value={kpis.routes}
          label="مسیر فعال"
          hint={`${kpis.unread} اعلان خوانده‌نشده`}
          tone="gold"
        />
        <KpiCard
          value={kpis.engine_status === "ENABLED" ? "روشن" : "متوقف"}
          label="وضعیت موتور"
          hint={`مصرف دیسک ${kpis.disk_used_percent}٪`}
          tone="violet"
        />
      </section>

      {/* بدنهٔ ۲ ستونهٔ نامتقارن: ستون اصلی + ویجت‌های سمت چپ (مطابق مرجع) */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_17.5rem]">
        {/* ستون اصلی: اعلان‌های اخیر */}
        <section className="min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">اعلان‌های اخیر</h2>
            <Link href={`/dashboard?ws=${wsId}&view=notifications`} className="text-xs font-semibold text-lavender">
              همه ←
            </Link>
          </div>
          <div className="mt-4 space-y-2">
            {notifications.length === 0 ? (
              <EmptyState text="هیچ اعلانی ندارید." />
            ) : (
              notifications.slice(0, 5).map((n) => (
                <div key={n.id} className="flex items-start gap-3 rounded-xl border border-dashLine bg-dashSurface p-4">
                  <span
                    className={`mt-1 size-2 shrink-0 rounded-full ${
                      n.severity === "CRITICAL" ? "bg-rose" : n.severity === "WARNING" ? "bg-lemon" : "bg-sky"
                    }`}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{n.title_fa}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-dashMuted">{n.body_fa}</p>
                  </div>
                  {!n.is_read ? (
                    <button
                      type="button"
                      onClick={() =>
                        markNotificationRead(wsId, n.id)
                          .then(() => setNotifications((prev) => prev.filter((x) => x.id !== n.id)))
                          .catch(() => undefined)
                      }
                      className="shrink-0 rounded-lg bg-dashSurface2 px-3 py-1.5 text-[11px] font-semibold text-dashMuted transition hover:bg-dashSurfaceHover"
                    >
                      خوانده شد
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </section>

        {/* ستون ویجت‌های سمت چپ — مطابق چیدمان مرجع */}
        <aside className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          {/* ویجت نیاز به توجه */}
          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <AlertCircle className="size-4 text-lemon" aria-hidden />
              نیاز به توجه
            </h3>
            <ul className="mt-3 space-y-2 text-xs leading-6 text-dashMuted">
              <li className="flex items-center justify-between gap-2">
                <span>اعلان خوانده‌نشده</span>
                <span className="font-bold text-lemon">{kpis.unread}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span>کارهای رسانهٔ فعال</span>
                <span className="font-bold text-sky">{kpis.active_media_jobs}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span>توقف اضطراری</span>
                <span className={`font-bold ${kpis.emergency_stop ? "text-rose" : "text-mint"}`}>
                  {kpis.emergency_stop ? "فعال" : "غیرفعال"}
                </span>
              </li>
            </ul>
          </div>

          {/* ویجت وضعیت سرویس‌ها */}
          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Activity className="size-4 text-mint" aria-hidden />
              وضعیت سرویس‌ها
            </h3>
            <ul className="mt-3 space-y-2 text-xs leading-6 text-dashMuted">
              <li className="flex items-center justify-between gap-2">
                <span>موتور انتقال</span>
                <span className={`font-bold ${kpis.engine_status === "ENABLED" ? "text-mint" : "text-lemon"}`}>
                  {kpis.engine_status === "ENABLED" ? "فعال" : "متوقف"}
                </span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span>مصرف دیسک</span>
                <span className="font-bold text-gold">{kpis.disk_used_percent}٪</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span>فضای آزاد</span>
                <span className="font-bold text-dashInk">{(kpis.disk_free_bytes / 1e9).toFixed(1)} گیگابایت</span>
              </li>
            </ul>
          </div>

          {/* ویجت میانبرها */}
          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Zap className="size-4 text-violet" aria-hidden />
              میانبرها
            </h3>
            <div className="mt-3 space-y-2">
              {(
                [
                  { href: `/dashboard?ws=${wsId}&view=sources`, label: "افزودن مبدأ پیام", icon: Radio, tone: "lemon" },
                  { href: `/dashboard?ws=${wsId}&view=destinations`, label: "افزودن مقصد پیام", icon: Send, tone: "mint" },
                  { href: `/dashboard?ws=${wsId}&view=formatting`, label: "قالب‌بندی پیام", icon: ArrowLeftRight, tone: "violet" },
                  { href: `/tickets?ws=${wsId}`, label: "تیکت پشتیبانی", icon: LifeBuoy, tone: "sky" },
                ] as { href: string; label: string; icon: typeof Radio; tone: IconTone }[]
              ).map((s) => (
                <Link
                  key={s.href}
                  href={s.href}
                  className="flex items-center gap-2.5 rounded-lg border border-dashLine bg-dashSurface2 px-3 py-2.5 text-xs font-semibold text-dashInk transition hover:bg-dashSurfaceHover"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-dashSurface">
                    <s.icon className="size-3.5" aria-hidden />
                  </span>
                  {s.label}
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function NotificationsView({ wsId }: { wsId: string }) {
  const [items, setItems] = useState<Notification[]>([]);
  const [err, setErr] = useState("");
  useEffect(() => {
    listNotifications(wsId)
      .then((n) => setItems(n.items))
      .catch((e) => setErr(e instanceof ApiError ? e.message : "خطا در اعلان‌ها"));
  }, [wsId]);
  return (
    <section>
      <h2 className="text-base font-bold">همهٔ اعلان‌ها</h2>
      {err ? <p className="mt-3 text-xs text-rose">{err}</p> : null}
      <div className="mt-4 space-y-2">
        {items.length === 0 && !err ? <EmptyState text="هیچ اعلانی ندارید." /> : null}
        {items.map((n) => (
          <div key={n.id} className="flex items-start gap-3 rounded-xl border border-dashLine bg-dashSurface p-4">
            <Bell className={`mt-0.5 size-4 shrink-0 ${n.is_read ? "text-dashMuted" : "text-rose"}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{n.title_fa}</p>
              <p className="mt-0.5 text-xs text-dashMuted">{n.body_fa}</p>
            </div>
            {!n.is_read ? (
              <button
                type="button"
                onClick={() =>
                  markNotificationRead(wsId, n.id)
                    .then(() => setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x))))
                    .catch(() => undefined)
                }
                className="shrink-0 rounded-lg bg-dashSurface2 px-3 py-1.5 text-[11px] font-semibold text-dashMuted transition hover:bg-dashSurfaceHover"
              >
                خوانده شد
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

function DashBody() {
  const params = useSearchParams();
  const router = useRouter();
  const wsId = params.get("ws");
  // ?view= منبع حقیقت نما است؛ کلیک روی هر زیرمنو فوراً نمای مربوطه را باز می‌کند.
  const view = params.get("view") ?? "overview";

  const [wsList, setWsList] = useState<{ id: string; display_name: string }[]>([]);
  useEffect(() => {
    if (!wsId) {
      listWorkspaces()
        .then((p) => setWsList(p.items))
        .catch(() => undefined);
    }
  }, [wsId]);

  const nav: NavItem[] = useMemo(() => {
    const wsQuery = wsId ?? "";
    return [
      { href: `/dashboard?ws=${wsQuery}`, label: "نمای کلی", icon: LayoutDashboard, iconTone: "lavender" },
      {
        href: `/dashboard?ws=${wsQuery}&view=sources`,
        label: "ارسال پیام‌ها",
        icon: Send,
        iconTone: "mint",
        children: [
          { href: `/dashboard?ws=${wsQuery}&view=sources`, label: "مبدأ پیام" },
          { href: `/dashboard?ws=${wsQuery}&view=destinations`, label: "مقصد پیام" },
          { href: `/dashboard?ws=${wsQuery}&view=formatting`, label: "قالب‌بندی پیام" },
          { href: `/dashboard?ws=${wsQuery}&view=ai-studio`, label: "استودیو هوشمند" },
          { href: `/dashboard?ws=${wsQuery}&view=logs`, label: "لاگ و وضعیت ارسال" },
        ],
      },
      { href: `/tickets?ws=${wsQuery}`, label: "تیکت پشتیبانی", icon: LifeBuoy, iconTone: "sky" },
      { href: `/orders?ws=${wsQuery}`, label: "سفارش‌ها", icon: ShoppingBag, iconTone: "gold" },
    ];
  }, [wsId]);
  const bottomNav: NavItem[] = useMemo(() => {
    const wsQuery = wsId ?? "";
    return [
      { href: `/dashboard?ws=${wsQuery}`, label: "خانه", icon: LayoutDashboard },
      { href: `/dashboard?ws=${wsQuery}&view=sources`, label: "مبدأ", icon: Radio },
      { href: `/dashboard?ws=${wsQuery}&view=destinations`, label: "مقصد", icon: Send },
      { href: `/tickets?ws=${wsQuery}`, label: "پشتیبانی", icon: LifeBuoy },
      { href: `/orders?ws=${wsQuery}`, label: "سفارش‌ها", icon: ShoppingBag },
    ];
  }, [wsId]);

  if (!wsId) {
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-bold">حساب کاربری شما</h1>
        <p className="text-sm text-dashMuted">
          برای دیدن داشبورد ابتدا وارد حساب کاربری خود شوید؛ پس از ورود، فضای کاری شما به‌صورت خودکار انتخاب می‌شود.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/auth" className="flex min-h-11 items-center rounded-xl bg-rose px-5 py-2.5 text-sm font-bold text-dashBg">
            ورود / ثبت‌نام
          </Link>
          {wsList.length ? (
            <Link href={`/dashboard?ws=${wsList[0].id}`} className="flex min-h-11 items-center rounded-xl border border-dashLine bg-dashSurface px-5 py-2.5 text-sm font-bold text-dashInk">
              ورود مستقیم به فضای کاری «{wsList[0].display_name}»
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <DashboardShell
      nav={nav}
      brand={{ title: "رله‌فورج", subtitle: "داشبورد حساب کاربری" }}
      bottomNav={bottomNav}
      footerAction={{
        label: "خروج از حساب",
        onClick: () => {
          void import("@/lib/api")
            .then(({ logout }) => logout())
            .finally(() => router.push("/auth"));
        },
      }}
    >
      {view === "sources" || view === "transfer" ? (
        <SourcesView wsId={wsId} />
      ) : view === "destinations" ? (
        <DestinationsView wsId={wsId} />
      ) : view === "formatting" ? (
        <FormattingView />
      ) : view === "ai-studio" ? (
        <AiStudioView wsId={wsId} />
      ) : view === "logs" ? (
        <LogsView wsId={wsId} />
      ) : view === "notifications" ? (
        <NotificationsView wsId={wsId} />
      ) : (
        <DashHome wsId={wsId} />
      )}
    </DashboardShell>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-dashMuted">در حال بارگذاری…</p>}>
      <DashBody />
    </Suspense>
  );
}
