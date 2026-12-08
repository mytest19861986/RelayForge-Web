"use client";

/**
 * داشبورد کاربر رله‌فورج (P2-NEXT-002).
 * نمای کلی + مبدا و انتقال (۴ تب پیام‌رسان) + اعلان‌ها؛ همهٔ داده‌ها از
 * API واقعی /api/v1/workspaces/... خوانده می‌شوند؛ نشست فقط کوکی HttpOnly.
 */

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeftRight,
  Bell,
  LayoutDashboard,
  LifeBuoy,
  ShoppingBag,
  Plus,
  Trash2,
  Search,
  Filter,
  Clock,
  Radio,
} from "lucide-react";
import { DashboardShell, KpiCard, EmptyState, type NavItem } from "@/lib/dash";
import {
  ApiError,
  listWorkspaces,
  workspaceDashboard,
  listSources,
  listDestinations,
  listRoutes,
  listNotifications,
  markNotificationRead,
  createSource,
  createDestination,
  createRoute,
  type Source,
  type Destination,
  type Route,
  type Notification,
  type WorkspaceDashboard,
} from "@/lib/api";

const MESSENGER_TABS = [
  { key: "EITAA", fa: "ایتا" },
  { key: "BALE", fa: "بله" },
  { key: "TELEGRAM", fa: "تلگرام" },
  { key: "RUBIKA_EXPERIMENTAL", fa: "روبیکا" },
] as const;

const KIND_FA: Record<string, string> = {
  TELEGRAM_BOT_CHANNEL: "کانال ربات تلگرام",
  TELEGRAM_DESKTOP_EXPORT: "خروجی دسکتاپ تلگرام",
  BALE_BOT_CHANNEL: "کانال ربات بله",
  MANUAL_STUDIO: "ورود دستی استودیو",
  RSS_FEED: "فید RSS",
  WEBHOOK_INBOUND: "وب‌هوک ورودی",
};

const PLATFORM_FA: Record<string, string> = {
  TELEGRAM: "تلگرام",
  BALE: "بله",
  EITAA: "ایتا",
  RUBIKA_EXPERIMENTAL: "روبیکا",
  SOROUSH_EXPERIMENTAL: "سروش",
};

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
          <Link href="/dashboard?view=notifications" className="text-xs font-semibold text-dashAccentStrong">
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

function TransferSection({ wsId }: { wsId: string }) {
  const [tab, setTab] = useState<string>("EITAA");
  const [sources, setSources] = useState<Source[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // فرم تعریف مبدا
  const [srcTitle, setSrcTitle] = useState("");
  const [srcChannel, setSrcChannel] = useState("");
  const [srcKind, setSrcKind] = useState<string>("TELEGRAM_BOT_CHANNEL");
  // فرم تعریف مقصد
  const [dstName, setDstName] = useState("");
  const [dstChat, setDstChat] = useState("");
  const [dstSecret, setDstSecret] = useState("");
  // انتخاب‌های ساخت مسیر
  const [selSources, setSelSources] = useState<string[]>([]);
  const [selDests, setSelDests] = useState<string[]>([]);
  const [mode, setMode] = useState<"live" | "archive">("live");
  const [mediaFilter, setMediaFilter] = useState<string>("ALL");
  const [keywords, setKeywords] = useState("");
  const [removeWords, setRemoveWords] = useState("");

  const reload = useCallback(() => {
    setErr("");
    Promise.all([listSources(wsId), listDestinations(wsId), listRoutes(wsId)])
      .then(([s, d, r]) => {
        setSources(s.items);
        setDestinations(d.items);
        setRoutes(r.items);
      })
      .catch((e) => setErr(e instanceof ApiError ? e.message : "خطا در بارگذاری فهرست‌ها"));
  }, [wsId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const tabSources = sources.filter((s) =>
    tab === "EITAA"
      ? s.source_kind === "WEBHOOK_INBOUND" && s.webhook_platform === "telegram"
      : tab === "BALE"
        ? s.source_kind === "BALE_BOT_CHANNEL"
        : tab === "TELEGRAM"
          ? s.source_kind === "TELEGRAM_BOT_CHANNEL" || s.source_kind === "TELEGRAM_DESKTOP_EXPORT"
          : s.source_kind === "MANUAL_STUDIO" || s.source_kind === "RSS_FEED",
  );
  const tabDestinations = destinations.filter((d) => {
    if (tab === "EITAA") return d.platform === "EITAA";
    if (tab === "BALE") return d.platform === "BALE";
    if (tab === "TELEGRAM") return d.platform === "TELEGRAM";
    return d.platform === "RUBIKA_EXPERIMENTAL";
  });
  const tabRoutes = routes.filter((r) => r.is_enabled);

  const addSource = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await createSource(wsId, {
        source_kind: srcKind as Source["source_kind"],
        canonical_channel_id: srcChannel.trim(),
        display_title: srcTitle.trim(),
        webhook_platform: srcKind === "WEBHOOK_INBOUND" ? "telegram" : null,
        republish_rights_attested: true,
      });
      setSrcTitle("");
      setSrcChannel("");
      reload();
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "خطا در ثبت مبدا");
    } finally {
      setBusy(false);
    }
  };

  const addDestination = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await createDestination(wsId, {
        platform: tab as Destination["platform"],
        display_name: dstName.trim(),
        canonical_chat_id: dstChat.trim(),
        secret_id: dstSecret.trim(),
        backlog_mode: mode === "archive" ? "INCLUDE_BACKLOG" : "NEW_ONLY",
      });
      setDstName("");
      setDstChat("");
      setDstSecret("");
      reload();
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "خطا در ثبت مقصد");
    } finally {
      setBusy(false);
    }
  };

  const addRoute = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const filter: Record<string, unknown> = {};
      if (mediaFilter !== "ALL") filter["media_type"] = mediaFilter;
      if (keywords.trim()) filter["keywords_any"] = keywords.split(/[،,]/).map((w) => w.trim()).filter(Boolean);
      const transform: Record<string, unknown> = {};
      if (removeWords.trim()) transform["remove_words"] = removeWords.split(/[،,]/).map((w) => w.trim()).filter(Boolean);
      await createRoute(wsId, {
        slug: `route-${Date.now().toString(36)}`,
        display_name: `انتقال ${MESSENGER_TABS.find((t) => t.key === tab)?.fa ?? tab} → ${selDests.length} مقصد`,
        route_mode: "RULES",
        source_ids: selSources,
        destination_ids: selDests,
        filter_ast: filter,
        transform_rules: transform,
        daily_post_cap: 50,
      });
      setSelSources([]);
      setSelDests([]);
      reload();
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "خطا در ساخت مسیر");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h2 className="text-base font-bold">مبدا و انتقال</h2>
      <p className="mt-1 text-xs text-dashMuted">
        برای هر پیام‌رسان، مبدا را تعریف کنید و مقصدها را انتخاب کنید.
      </p>

      {/* تب‌های ۴ پیام‌رسان */}
      <div className="mt-4 flex gap-1.5 overflow-x-auto rounded-xl border border-dashLine bg-dashSurface p-1.5">
        {MESSENGER_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`flex-1 whitespace-nowrap rounded-lg px-4 py-2.5 text-[13px] font-semibold transition ${
              tab === t.key ? "bg-dashAccent/12 text-dashAccentStrong" : "text-dashMuted hover:bg-dashSurface2"
            }`}
            aria-pressed={tab === t.key}
          >
            {t.fa}
          </button>
        ))}
      </div>

      {err ? (
        <p className="mt-3 rounded-lg bg-dashAccentSoft px-3 py-2 text-xs text-dashAccentStrong">{err}</p>
      ) : null}

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        {/* ستون مبدا و مقصد */}
        <div className="space-y-4">
          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Radio className="size-4 text-dashAccentStrong" aria-hidden />
              مبدا در {MESSENGER_TABS.find((t) => t.key === tab)?.fa}
            </h3>
            {tabSources.length ? (
              <ul className="mt-3 space-y-2">
                {tabSources.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-dashSurface2 px-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{s.display_title}</p>
                      <p className="truncate text-[11px] text-dashMuted">
                        {KIND_FA[s.source_kind]} — {s.canonical_channel_id}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${s.is_active ? "bg-dashOk/10 text-dashOk" : "bg-dashWarn/10 text-dashWarn"}`}>
                      {s.is_active ? "فعال" : "غیرفعال"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-dashMuted">هنوز مبدا برای این پیام‌رسان تعریف نشده است.</p>
            )}
            <form onSubmit={addSource} className="mt-4 space-y-2 border-t border-dashLine pt-4">
              <p className="text-[11px] font-bold text-dashMuted">افزودن مبدا جدید</p>
              <input
                value={srcTitle}
                onChange={(e) => setSrcTitle(e.target.value)}
                placeholder="عنوان نمایشی (مثلاً: کانال اخبار)"
                required
                className="w-full rounded-lg border border-dashLine bg-dashBg px-3 py-2.5 text-xs outline-none focus:border-dashAccent"
              />
              <input
                value={srcChannel}
                onChange={(e) => setSrcChannel(e.target.value)}
                placeholder="شناسهٔ کانال (مثلاً: @mychannel)"
                required
                className="w-full rounded-lg border border-dashLine bg-dashBg px-3 py-2.5 text-xs outline-none focus:border-dashAccent"
              />
              <select
                value={srcKind}
                onChange={(e) => setSrcKind(e.target.value)}
                className="w-full rounded-lg border border-dashLine bg-dashBg px-3 py-2.5 text-xs outline-none focus:border-dashAccent"
              >
                <option value="TELEGRAM_BOT_CHANNEL">کانال ربات تلگرام</option>
                <option value="TELEGRAM_DESKTOP_EXPORT">خروجی دسکتاپ تلگرام</option>
                <option value="BALE_BOT_CHANNEL">کانال ربات بله</option>
                <option value="WEBHOOK_INBOUND">وب‌هوک ورودی</option>
                <option value="MANUAL_STUDIO">ورود دستی</option>
                <option value="RSS_FEED">فید RSS</option>
              </select>
              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-dashAccent px-3 py-2.5 text-xs font-bold text-white transition hover:bg-dashAccentStrong disabled:opacity-60"
              >
                <Plus className="size-4" aria-hidden />
                ثبت مبدا
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <ArrowLeftRight className="size-4 text-dashInfo" aria-hidden />
              مقصدهای {MESSENGER_TABS.find((t) => t.key === tab)?.fa}
            </h3>
            {tabDestinations.length ? (
              <ul className="mt-3 space-y-2">
                {tabDestinations.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg bg-dashSurface2 px-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{d.display_name}</p>
                      <p className="truncate text-[11px] text-dashMuted">
                        {PLATFORM_FA[d.platform]} — {d.canonical_chat_id}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${d.is_enabled ? "bg-dashOk/10 text-dashOk" : "bg-dashWarn/10 text-dashWarn"}`}>
                      {d.is_enabled ? "فعال" : "متوقف"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-dashMuted">هنوز مقصدی برای این پیام‌رسان تعریف نشده است.</p>
            )}
            <form onSubmit={addDestination} className="mt-4 space-y-2 border-t border-dashLine pt-4">
              <p className="text-[11px] font-bold text-dashMuted">افزودن مقصد جدید</p>
              <input
                value={dstName}
                onChange={(e) => setDstName(e.target.value)}
                placeholder="نام نمایشی مقصد (مثلاً: کانال اطلاع‌رسانی)"
                required
                className="w-full rounded-lg border border-dashLine bg-dashBg px-3 py-2.5 text-xs outline-none focus:border-dashAccent"
              />
              <input
                value={dstChat}
                onChange={(e) => setDstChat(e.target.value)}
                placeholder="شناسهٔ گفت‌وگوی مقصد (مثلاً: @mychannel یا -1001234567890)"
                required
                className="w-full rounded-lg border border-dashLine bg-dashBg px-3 py-2.5 text-xs outline-none focus:border-dashAccent"
              />
              <input
                value={dstSecret}
                onChange={(e) => setDstSecret(e.target.value)}
                placeholder="شناسهٔ راز (توکن ربات/تنظیمات اتصال) — از بخش امنیت فضای کاری"
                required
                className="w-full rounded-lg border border-dashLine bg-dashBg px-3 py-2.5 text-xs outline-none focus:border-dashAccent"
              />
              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-dashAccent px-3 py-2.5 text-xs font-bold text-white transition hover:bg-dashAccentStrong disabled:opacity-60"
              >
                <Plus className="size-4" aria-hidden />
                ثبت مقصد
              </button>
            </form>
          </div>
        </div>

        {/* ستون ساخت مسیر و فیلتر */}
        <div className="space-y-4">
          <form onSubmit={addRoute} className="space-y-4 rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <ArrowLeftRight className="size-4 text-dashOk" aria-hidden />
              ساخت مسیر انتقال
            </h3>

            <div>
              <p className="text-[11px] font-bold text-dashMuted">مبدا (حداقل یکی)</p>
              <div className="mt-2 space-y-1.5">
                {sources.length === 0 ? (
                  <p className="text-xs text-dashMuted">ابتدا یک مبدا ثبت کنید.</p>
                ) : (
                  sources.map((s) => (
                    <label key={s.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-dashLine px-3 py-2 text-xs has-checked:border-dashAccent">
                      <input
                        type="checkbox"
                        checked={selSources.includes(s.id)}
                        onChange={(e) =>
                          setSelSources((prev) => (e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id)))
                        }
                        className="size-4 accent-[#ff6b6b]"
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {s.display_title}
                        <span className="ms-1 text-[10px] text-dashMuted">({KIND_FA[s.source_kind]})</span>
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold text-dashMuted">مقاصد چندگانه (حداقل یکی)</p>
              <div className="mt-2 space-y-1.5">
                {destinations.length === 0 ? (
                  <p className="text-xs text-dashMuted">ابتدا یک مقصد ثبت کنید.</p>
                ) : (
                  destinations.map((d) => (
                    <label key={d.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-dashLine px-3 py-2 text-xs has-checked:border-dashAccent">
                      <input
                        type="checkbox"
                        checked={selDests.includes(d.id)}
                        onChange={(e) =>
                          setSelDests((prev) => (e.target.checked ? [...prev, d.id] : prev.filter((x) => x !== d.id)))
                        }
                        className="size-4 accent-[#ff6b6b]"
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {d.display_name}
                        <span className="ms-1 text-[10px] text-dashMuted">({PLATFORM_FA[d.platform]})</span>
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <fieldset>
              <legend className="text-[11px] font-bold text-dashMuted">حالت انتقال</legend>
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-dashLine px-3 py-2.5 text-xs has-checked:border-dashAccent">
                  <input type="radio" name="mode" checked={mode === "live"} onChange={() => setMode("live")} className="mt-0.5 size-4 accent-[#ff6b6b]" />
                  <span>
                    <span className="block font-semibold">
                      <Clock className="ms-1 inline size-3.5 text-dashOk" aria-hidden />
                      فقط پیام‌های جدید (زنده)
                    </span>
                    <span className="mt-0.5 block text-[10px] text-dashMuted">از لحظهٔ فعال‌سازی به بعد</span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-dashLine px-3 py-2.5 text-xs has-checked:border-dashAccent">
                  <input type="radio" name="mode" checked={mode === "archive"} onChange={() => setMode("archive")} className="mt-0.5 size-4 accent-[#ff6b6b]" />
                  <span>
                    <span className="block font-semibold">
                      <Search className="ms-1 inline size-3.5 text-dashInfo" aria-hidden />
                      آرشیو کانال با بازهٔ زمانی
                    </span>
                    <span className="mt-0.5 block text-[10px] text-dashMuted">پیام‌های گذشتهٔ کانال مبدأ</span>
                  </span>
                </label>
              </div>
            </fieldset>

            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-dashMuted">
                  <Filter className="ms-0.5 inline size-3.5" aria-hidden /> نوع رسانه
                </span>
                <select
                  value={mediaFilter}
                  onChange={(e) => setMediaFilter(e.target.value)}
                  className="w-full rounded-lg border border-dashLine bg-dashBg px-3 py-2 text-xs outline-none focus:border-dashAccent"
                >
                  <option value="ALL">همهٔ رسانه‌ها</option>
                  <option value="TEXT">فقط متن</option>
                  <option value="PHOTO">فقط عکس</option>
                  <option value="VIDEO">فقط ویدیو</option>
                  <option value="FILE">فقط فایل</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-dashMuted">کلمات کلیدی (با «،» جدا کنید)</span>
                <input
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="مثلاً: خبر، اورژانس"
                  className="w-full rounded-lg border border-dashLine bg-dashBg px-3 py-2 text-xs outline-none focus:border-dashAccent"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">
                <Trash2 className="ms-0.5 inline size-3.5" aria-hidden /> کلمات حذفی (با «،» جدا کنید)
              </span>
              <input
                value={removeWords}
                onChange={(e) => setRemoveWords(e.target.value)}
                placeholder="کلماتی که باید از متن حذف شوند"
                className="w-full rounded-lg border border-dashLine bg-dashBg px-3 py-2 text-xs outline-none focus:border-dashAccent"
              />
            </label>

            <button
              type="submit"
              disabled={busy || selSources.length === 0 || selDests.length === 0}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-dashAccent px-3 py-3 text-xs font-bold text-white transition hover:bg-dashAccentStrong disabled:opacity-50"
            >
              <Plus className="size-4" aria-hidden />
              ساخت مسیر و فعال‌سازی
            </button>
          </form>

          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="text-sm font-bold">مسیرهای فعال</h3>
            {tabRoutes.length ? (
              <ul className="mt-3 space-y-2">
                {tabRoutes.map((r) => (
                  <li key={r.id} className="rounded-lg bg-dashSurface2 px-3 py-2.5 text-xs">
                    <p className="font-semibold">{r.display_name}</p>
                    <p className="mt-0.5 text-[11px] text-dashMuted">
                      سقف روزانه: {r.daily_post_cap} پیام — حالت: {r.route_mode === "COPY" ? "کپی" : r.route_mode === "RULES" ? "قوانین" : "هوشمند"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-dashMuted">مسیر فعالی برای این تب وجود ندارد.</p>
            )}
          </div>
        </div>
      </div>
    </section>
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
  const view = params.get("view") ?? "overview";

  const [wsList, setWsList] = useState<{ id: string; display_name: string }[]>([]);
  useEffect(() => {
    if (!wsId) {
      listWorkspaces()
        .then((p) => setWsList(p.items))
        .catch(() => undefined);
    }
  }, [wsId]);

  const nav: NavItem[] = useMemo(
    () => [
      { href: `/dashboard?ws=${wsId ?? ""}`, label: "نمای کلی", icon: LayoutDashboard },
      { href: `/dashboard?ws=${wsId ?? ""}&view=transfer`, label: "مبدا و انتقال", icon: ArrowLeftRight },
      { href: `/tickets?ws=${wsId ?? ""}`, label: "تیکت پشتیبانی", icon: LifeBuoy },
      { href: `/orders?ws=${wsId ?? ""}`, label: "سفارش‌ها", icon: ShoppingBag },
    ],
    [wsId],
  );
  const bottomNav: NavItem[] = useMemo(
    () => [
      { href: `/dashboard?ws=${wsId ?? ""}`, label: "خانه", icon: LayoutDashboard },
      { href: `/dashboard?ws=${wsId ?? ""}&view=transfer`, label: "انتقال", icon: ArrowLeftRight },
      { href: `/tickets?ws=${wsId ?? ""}`, label: "پشتیبانی", icon: LifeBuoy },
      { href: `/orders?ws=${wsId ?? ""}`, label: "سفارش‌ها", icon: ShoppingBag },
      { href: `/dashboard?ws=${wsId ?? ""}&view=notifications`, label: "بیشتر", icon: Bell },
    ],
    [wsId],
  );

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
      {view === "transfer" ? <TransferSection wsId={wsId} /> : view === "notifications" ? <NotificationsView wsId={wsId} /> : <DashHome wsId={wsId} />}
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
