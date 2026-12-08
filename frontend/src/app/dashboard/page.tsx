"use client";

/**
 * داشبورد کاربر رله‌فورج (P2-NEXT-002 → P2-NEXT-003).
 * نمای کلی + بخش «ارسال پیام‌ها» با زیرمنوهای متصل به ?view= (useSearchParams):
 * مبدأ پیام، مقصد پیام، قالب‌بندی پیام، استودیو هوشمند، لاگ و وضعیت ارسال؛
 * به‌علاوهٔ اعلان‌ها و تیکت/سفارش‌ها. همهٔ داده‌ها از API واقعی
 * /api/v1/workspaces/... خوانده می‌شوند؛ نشست فقط کوکی HttpOnly.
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
} from "lucide-react";
import { DashboardShell, KpiCard, EmptyState, type NavItem } from "@/lib/dash";
import {
  ApiError,
  listWorkspaces,
  workspaceDashboard,
  listNotifications,
  markNotificationRead,
  type Notification,
  type WorkspaceDashboard,
} from "@/lib/api";
import { SourcesView, DestinationsView } from "./messaging";
import { FormattingView, AiStudioView, LogsView } from "./messaging-extra";

function DashHome({ wsId }: { wsId: string }) {
  const [kpis, setKpis] = useState<WorkspaceDashboard | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    setErr("");
    workspaceDashboard(wsId)
      .then((d) => alive && setKpis(d))
      .catch((e) => alive && setErr(e instanceof ApiError ? e.message : "خطا در بارگذاری نمای کلی"));
    listNotifications(wsId)
      .then((n) => alive && setNotifications(n.items))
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
    <div className="space-y-6">
      <section>
        <h2 className="text-base font-bold">نمای کلی</h2>
        <p className="mt-1 text-xs text-dashMuted">آمار زندهٔ فضای کاری شما</p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <KpiCard value={kpis.sources} label="مبدا فعال" tone="accent" />
          <KpiCard value={kpis.destinations} label="مقصد فعال" tone="info" />
          <KpiCard value={kpis.routes} label="مسیر فعال" tone="ok" />
          <KpiCard value={kpis.unread} label="اعلان خوانده‌نشده" tone="warn" />
          <KpiCard
            value={kpis.engine_status === "ENABLED" ? "روشن" : "متوقف"}
            label="وضعیت موتور"
            tone={kpis.engine_status === "ENABLED" ? "ok" : "warn"}
          />
          <KpiCard
            value={`${kpis.disk_used_percent}٪`}
            label="مصرف دیسک"
            hint={`${(kpis.disk_free_bytes / 1e9).toFixed(1)} گیگابایت آزاد`}
            tone="dark"
          />
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">اعلان‌های اخیر</h2>
          <Link href={`/dashboard?ws=${wsId}&view=notifications`} className="text-xs font-semibold text-dashAccentStrong">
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
                    n.severity === "CRITICAL" ? "bg-dashAccentStrong" : n.severity === "WARNING" ? "bg-dashWarn" : "bg-dashInfo"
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
                    className="shrink-0 rounded-lg bg-dashSurface2 px-3 py-1.5 text-[11px] font-semibold text-dashMuted"
                  >
                    خوانده شد
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>
      </section>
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
      {err ? <p className="mt-3 text-xs text-dashAccentStrong">{err}</p> : null}
      <div className="mt-4 space-y-2">
        {items.length === 0 && !err ? <EmptyState text="هیچ اعلانی ندارید." /> : null}
        {items.map((n) => (
          <div key={n.id} className="flex items-start gap-3 rounded-xl border border-dashLine bg-dashSurface p-4">
            <Bell className={`mt-0.5 size-4 shrink-0 ${n.is_read ? "text-dashMuted" : "text-dashAccentStrong"}`} aria-hidden />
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
                className="shrink-0 rounded-lg bg-dashSurface2 px-3 py-1.5 text-[11px] font-semibold text-dashMuted"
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
      { href: `/dashboard?ws=${wsQuery}`, label: "نمای کلی", icon: LayoutDashboard },
      {
        href: `/dashboard?ws=${wsQuery}&view=sources`,
        label: "ارسال پیام‌ها",
        icon: Send,
        children: [
          { href: `/dashboard?ws=${wsQuery}&view=sources`, label: "مبدأ پیام" },
          { href: `/dashboard?ws=${wsQuery}&view=destinations`, label: "مقصد پیام" },
          { href: `/dashboard?ws=${wsQuery}&view=formatting`, label: "قالب‌بندی پیام" },
          { href: `/dashboard?ws=${wsQuery}&view=ai-studio`, label: "استودیو هوشمند" },
          { href: `/dashboard?ws=${wsQuery}&view=logs`, label: "لاگ و وضعیت ارسال" },
        ],
      },
      { href: `/tickets?ws=${wsQuery}`, label: "تیکت پشتیبانی", icon: LifeBuoy },
      { href: `/orders?ws=${wsQuery}`, label: "سفارش‌ها", icon: ShoppingBag },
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
          <Link href="/auth" className="flex min-h-11 items-center rounded-xl bg-dashAccent px-5 py-2.5 text-sm font-bold text-white">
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
