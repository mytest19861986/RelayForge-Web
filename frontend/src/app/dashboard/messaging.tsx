"use client";

/**
 * بخش «ارسال پیام‌ها» داشبورد کاربر — M-MSG-1 / P2-NEXT-003 → P2-NEXT-004.
 *
 * نمای «مبدأ پیام» (?view=sources):
 *   ۴ تب پیام‌رسان (ایتا | بله | تلگرام | روبیکا) با تنظیمات تخصصی هرکدام؛
 *   تلگرام دو حالت اتصال (حساب کاربری API ID/Hash در برابر ربات BotFather)
 *   با کارت راهنمای محدودیت‌ها؛ حالت دریافت زنده/آرشیو؛ سقف حجم فایل؛
 *   فیلتر محتوای مستقل برای هر مبدأ + جایگزینی هوشمند (Find & Replace)؛
 *   انتخاب چک‌باکسی مقصدهای موازی زیر هر مبدأ.
 *   P2-NEXT-004: دکمهٔ حذف هر مبدأ (با تأییدیه) از طریق PATCH is_active=false.
 *
 * نمای «مقصد پیام» (?view=destinations):
 *   ۴ تب/فیلتر پیام‌رسان برای ساخت، مشاهده، ویرایش و حذف مقصدها با برچسب یکتا.
 *
 * همهٔ داده‌ها از API واقعی /api/v1/workspaces/{ws}/... ؛ اعتبارنامه‌ها از طریق
 * گاوصندوق امن (POST /security/secrets) ذخیره و فقط شناسهٔ آن‌ها ارجاع می‌شود؛
 * مقدار خام هرگز در JS ذخیره نمی‌شود (صفر localStorage/sessionStorage).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Radio,
  Send,
  Plus,
  Trash2,
  Search,
  Clock,
  Archive,
  Filter,
  Pencil,
  X,
  ShieldCheck,
  Hash,
  Link2,
  AlertTriangle,
  CheckCircle2,
  Power,
  Repeat,
} from "lucide-react";
import { EmptyState } from "@/lib/dash";
import {
  ApiError,
  listSources,
  createSource,
  updateSource,
  listDestinations,
  createDestination,
  updateDestination,
  listRoutes,
  createRoute,
  updateRoute,
  createSecret,
  type Source,
  type Destination,
  type Route,
  type SecretKind,
} from "@/lib/api";

/* ---------- ثابت‌های مشترک ---------- */

export const MESSENGER_TABS = [
  { key: "EITAA", fa: "ایتا" },
  { key: "BALE", fa: "بله" },
  { key: "TELEGRAM", fa: "تلگرام" },
  { key: "RUBIKA_EXPERIMENTAL", fa: "روبیکا" },
] as const;

export type MessengerKey = (typeof MESSENGER_TABS)[number]["key"];

export const PLATFORM_FA: Record<string, string> = {
  TELEGRAM: "تلگرام",
  BALE: "بله",
  EITAA: "ایتا",
  RUBIKA_EXPERIMENTAL: "روبیکا",
  SOROUSH_EXPERIMENTAL: "سروش",
};

export const KIND_FA: Record<string, string> = {
  TELEGRAM_BOT_CHANNEL: "ربات تلگرام",
  TELEGRAM_DESKTOP_EXPORT: "حساب کاربری تلگرام",
  BALE_BOT_CHANNEL: "ربات بله",
  MANUAL_STUDIO: "ورود دستی استودیو",
  RSS_FEED: "فید RSS",
  WEBHOOK_INBOUND: "پل وب‌هوک",
};

/** نوع راز هر پیام‌رسان — مطابق قرارداد گاوصندوق امن بک‌اند */
const PLATFORM_SECRET_KIND: Record<string, SecretKind> = {
  TELEGRAM: "TELEGRAM_BOT_TOKEN",
  BALE: "BALE_BOT_TOKEN",
  EITAA: "EITAA_API_TOKEN",
  RUBIKA_EXPERIMENTAL: "RUBIKA_BOT_TOKEN",
  SOROUSH_EXPERIMENTAL: "SOROUSH_BOT_TOKEN",
};

/** انواع رسانه برای فیلتر محتوا — مطابق content_kind موتور قواعد */
const MEDIA_KINDS: { key: string; fa: string }[] = [
  { key: "TEXT", fa: "متن" },
  { key: "IMAGE", fa: "عکس" },
  { key: "VIDEO", fa: "ویدیو" },
  { key: "DOCUMENT", fa: "فایل" },
  { key: "AUDIO", fa: "صوت" },
  { key: "VOICE_NOTE", fa: "پیام صوتی" },
  { key: "ALBUM", fa: "آلبوم" },
];

function ErrorNote({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-1.5 rounded-lg bg-rose/10 px-3 py-2 text-xs leading-5 text-rose">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>{text}</span>
    </p>
  );
}

function SuccessNote({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-1.5 rounded-lg bg-mint/10 px-3 py-2 text-xs leading-5 text-mint">
      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>{text}</span>
    </p>
  );
}

/** تب‌های ۴ پیام‌رسان — ظاهر یکدست تم تاریک پاستلی */
function MessengerTabs({
  tab,
  onChange,
}: {
  tab: MessengerKey;
  onChange: (key: MessengerKey) => void;
}) {
  return (
    <div
      className="flex gap-1.5 overflow-x-auto rounded-xl border border-dashLine bg-dashSurface p-1.5"
      role="tablist"
      aria-label="انتخاب پیام‌رسان"
    >
      {MESSENGER_TABS.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={tab === t.key}
          onClick={() => onChange(t.key)}
          className={`min-w-[72px] flex-1 whitespace-nowrap rounded-lg px-4 py-2.5 text-[13px] font-semibold transition ${
            tab === t.key ? "bg-lavender/15 text-lavender" : "text-dashMuted hover:bg-dashSurface2"
          }`}
        >
          {t.fa}
        </button>
      ))}
    </div>
  );
}

const inputCls =
  "w-full rounded-lg border border-dashLine bg-dashSurface2 px-3 py-2.5 text-xs text-dashInk outline-none transition focus:border-lavender";

/* ============================================================
   نمای «مبدأ پیام» — هستهٔ مایلستون M-MSG-1
   ============================================================ */

interface AddSourceForm {
  title: string;
  channel: string;
  tgMode: "account" | "bot";
  apiId: string;
  apiHash: string;
  botToken: string;
  baleToken: string;
  webhookSecret: string;
}

const EMPTY_FORM: AddSourceForm = {
  title: "",
  channel: "",
  tgMode: "account",
  apiId: "",
  apiHash: "",
  botToken: "",
  baleToken: "",
  webhookSecret: "",
};

export function SourcesView({ wsId }: { wsId: string }) {
  const [tab, setTab] = useState<MessengerKey>("TELEGRAM");
  const [sources, setSources] = useState<Source[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<AddSourceForm>(EMPTY_FORM);
  const [webhookToken, setWebhookToken] = useState("");

  const set = <K extends keyof AddSourceForm>(key: K, value: AddSourceForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const reload = useCallback(() => {
    setErr("");
    Promise.all([listSources(wsId), listDestinations(wsId), listRoutes(wsId)])
      .then(([s, d, r]) => {
        setSources(s.items);
        setDestinations(d.items);
        setRoutes(r.items);
      })
      .catch((e) =>
        setErr(e instanceof ApiError ? e.message : "خطا در بارگذاری فهرست مبدأها و مقصدها"),
      );
  }, [wsId]);

  useEffect(() => {
    reload();
  }, [reload]);

  /** مبدهای متعلق به تب فعال */
  const tabSources = useMemo(
    () =>
      sources.filter((s) => {
        if (tab === "TELEGRAM")
          return s.source_kind === "TELEGRAM_BOT_CHANNEL" || s.source_kind === "TELEGRAM_DESKTOP_EXPORT";
        if (tab === "BALE") return s.source_kind === "BALE_BOT_CHANNEL";
        return s.source_kind === "WEBHOOK_INBOUND"; // ایتا و روبیکا از پل وب‌هوک
      }),
    [sources, tab],
  );

  const switchTab = (key: MessengerKey) => {
    setTab(key);
    setForm(EMPTY_FORM);
    setNote("");
    setWebhookToken("");
    setErr("");
  };

  /** ثبت مبدا جدید — اعتبارنامه‌ها ابتدا در گاوصندوق امن ذخیره و سپس ارجاع می‌شوند */
  const submitSource = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setNote("");
    setWebhookToken("");
    try {
      const title = form.title.trim();
      const channel = form.channel.trim();
      if (tab === "TELEGRAM" && form.tgMode === "bot") {
        // حالت ۲: ربات تلگرام (BotFather) — دریافت زنده، بدون آرشیو
        if (!form.botToken.trim()) throw new ApiError(422, "توکن ربات BotFather را وارد کنید.");
        const secret = await createSecret(
          wsId,
          "TELEGRAM_BOT_TOKEN",
          `تلگرام — ربات: ${title}`,
          form.botToken.trim(),
        );
        await createSource(wsId, {
          source_kind: "TELEGRAM_BOT_CHANNEL",
          canonical_channel_id: channel,
          display_title: title,
          secret_id: secret.id,
          republish_rights_attested: true,
        });
        setNote("مبدأ ربات تلگرام ثبت شد؛ اعتبارنامه در گاوصندوق امن ذخیره و به مبدا متصل شد.");
      } else if (tab === "TELEGRAM") {
        // حالت ۱: حساب کاربری تلگرام (API ID + API Hash) — مناسب آرشیو
        if (form.apiId.trim() && form.apiHash.trim()) {
          await createSecret(
            wsId,
            "TELEGRAM_BOT_TOKEN",
            `تلگرام — حساب کاربری: ${title}`,
            `${form.apiId.trim()}:${form.apiHash.trim()}`,
          );
          setNote(
            "مبدأ حساب کاربری تلگرام ثبت شد؛ اعتبارنامهٔ API ID/Hash به‌صورت رمزنگاری‌شده در گاوصندوق امن ذخیره شد.",
          );
        } else {
          setNote("مبدأ حساب کاربری تلگرام ثبت شد.");
        }
        await createSource(wsId, {
          source_kind: "TELEGRAM_DESKTOP_EXPORT",
          canonical_channel_id: channel,
          display_title: title,
          secret_id: null,
          republish_rights_attested: true,
        });
      } else if (tab === "BALE") {
        if (!form.baleToken.trim()) throw new ApiError(422, "توکن ربات بله را وارد کنید.");
        const secret = await createSecret(
          wsId,
          "BALE_BOT_TOKEN",
          `بله — ربات: ${title}`,
          form.baleToken.trim(),
        );
        await createSource(wsId, {
          source_kind: "BALE_BOT_CHANNEL",
          canonical_channel_id: channel,
          display_title: title,
          secret_id: secret.id,
          republish_rights_attested: true,
        });
        setNote("مبدأ ربات بله ثبت شد؛ توکن در گاوصندوق امن ذخیره و به مبدا متصل شد.");
      } else {
        // ایتا / روبیکا — پل وب‌هوک ورودی
        const platformFa = tab === "EITAA" ? "ایتا" : "روبیکا";
        const secretId =
          form.webhookSecret.trim()
            ? (
                await createSecret(
                  wsId,
                  "WEBHOOK_SIGNING_SECRET",
                  `${platformFa} — کلید وب‌هوک: ${title}`,
                  form.webhookSecret.trim(),
                )
              ).id
            : null;
        const created = await createSource(wsId, {
          source_kind: "WEBHOOK_INBOUND",
          webhook_platform: "telegram",
          canonical_channel_id: channel,
          display_title: title,
          secret_id: secretId,
          republish_rights_attested: true,
        });
        setNote(`مبدأ ${platformFa} از طریق پل وب‌هوک ثبت شد.`);
        if (created?.webhook_token) setWebhookToken(created.webhook_token);
      }
      setForm((prev) => ({ ...EMPTY_FORM, tgMode: prev.tgMode }));
      reload();
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "خطا در ثبت مبدا");
    } finally {
      setBusy(false);
    }
  };

  const isTelegramAccount = tab === "TELEGRAM" && form.tgMode === "account";

  return (
    <section>
      <h2 className="text-base font-bold">مبدأ پیام</h2>
      <p className="mt-1 text-xs leading-5 text-dashMuted">
        برای هر پیام‌رسان، کانال مبدأ را تعریف کنید و زیر همان مبدا، مقصدهای موازی را انتخاب کنید.
      </p>

      <div className="mt-4">
        <MessengerTabs tab={tab} onChange={switchTab} />
      </div>

      {err ? (
        <div className="mt-3">
          <ErrorNote text={err} />
        </div>
      ) : null}
      {note ? (
        <div className="mt-3">
          <SuccessNote text={note} />
        </div>
      ) : null}
      {webhookToken ? (
        <div className="mt-3 rounded-xl border border-dashLine bg-dashSurface p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold">
            <ShieldCheck className="size-4 text-mint" aria-hidden />
            کلید پل وب‌هوک این مبدا (فقط یک‌بار نمایش داده می‌شود):
          </p>
          <p className="mt-2 break-all rounded-lg bg-dashSurface2 px-3 py-2 font-mono text-[11px] text-dashInk" dir="ltr">
            {webhookToken}
          </p>
          <p className="mt-2 text-[11px] leading-5 text-dashMuted">
            درخواست‌های ارسالی به «/api/v1/webhooks/inbound/telegram/این‌کلید» با هدر
            X-Telegram-Bot-Api-Secret-Token در پل ثبت و در صورتی که شناسهٔ کانال مطابقت کند، وارد صف انتقال می‌شوند.
          </p>
        </div>
      ) : null}

      <div className="mt-4 space-y-4">
        {/* ---------- کارت افزودن مبدا ---------- */}
        <form onSubmit={submitSource} className="rounded-xl border border-dashLine bg-dashSurface p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Radio className="size-4 text-rose" aria-hidden />
            افزودن مبدا در {MESSENGER_TABS.find((t) => t.key === tab)?.fa}
          </h3>

          {/* تلگرام: انتخاب حالت اتصال با کارت راهنمای محدودیت‌ها */}
          {tab === "TELEGRAM" ? (
            <fieldset className="mt-3">
              <legend className="text-[11px] font-bold text-dashMuted">حالت اتصال</legend>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label
                  className={`cursor-pointer rounded-xl border p-3 transition has-checked:border-lavender has-checked:bg-lavender/10 ${
                    form.tgMode === "account" ? "border-lavender bg-lavender/10" : "border-dashLine"
                  }`}
                >
                  <span className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="tg-mode"
                      checked={form.tgMode === "account"}
                      onChange={() => set("tgMode", "account")}
                      className="mt-0.5 size-4 shrink-0 accent-[#a78bfa]"
                    />
                    <span>
                      <span className="block text-xs font-bold">حساب کاربری تلگرام (API ID و API Hash)</span>
                      <span className="mt-1 block text-[11px] leading-5 text-dashMuted">
                        مناسب خواندن آرشیو قدیمی و کانال‌های عمومی؛ نیازی به ادمین بودن ربات نیست.
                      </span>
                    </span>
                  </span>
                </label>
                <label
                  className={`cursor-pointer rounded-xl border p-3 transition has-checked:border-lavender has-checked:bg-lavender/10 ${
                    form.tgMode === "bot" ? "border-lavender bg-lavender/10" : "border-dashLine"
                  }`}
                >
                  <span className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="tg-mode"
                      checked={form.tgMode === "bot"}
                      onChange={() => set("tgMode", "bot")}
                      className="mt-0.5 size-4 shrink-0 accent-[#a78bfa]"
                    />
                    <span>
                      <span className="block text-xs font-bold">ربات تلگرام (توکن BotFather)</span>
                      <span className="mt-1 block text-[11px] leading-5 text-dashMuted">
                        مناسب دریافت زندهٔ پیام‌های جدید در کانال‌هایی که ربات در آن‌ها ادمین است.
                        <span className="font-semibold text-lemon"> خواندن آرشیو قدیمی ممکن نیست.</span>
                      </span>
                    </span>
                  </span>
                </label>
              </div>
            </fieldset>
          ) : (
            <p className="mt-3 rounded-lg bg-dashSurface2 px-3 py-2 text-[11px] leading-5 text-dashMuted">
              {tab === "BALE"
                ? "مبدأ بله از طریق ربات بله فعال می‌شود؛ ربات باید در کانال مبدأ ادمین باشد."
                : tab === "EITAA"
                  ? "ایتا سرویس رسمی دریافت پیام ارائه نمی‌دهد؛ پیام‌های کانال ایتای شما از طریق پل وب‌هوک رله‌فورج (سازگار با قالب Bot API) دریافت می‌شوند."
                  : "روبیکا در نسخهٔ آزمایشی از همان پل وب‌هوک رله‌فورج برای دریافت پیام‌های کانال استفاده می‌کند."}
            </p>
          )}

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">عنوان نمایشی مبدأ</span>
              <input
                value={form.title}
                onChange={(e) => set("title", e.target.value)}
                placeholder="مثلاً: کانال اخبار"
                required
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">
                شناسهٔ کانال مبدأ{" "}
                {isTelegramAccount || tab === "EITAA" || tab === "RUBIKA_EXPERIMENTAL"
                  ? "(عددی، مثل -1001234567890)"
                  : "(@نام‌کاربری یا شناسهٔ عددی)"}
              </span>
              <input
                value={form.channel}
                onChange={(e) => set("channel", e.target.value)}
                placeholder={
                  isTelegramAccount || tab === "EITAA" || tab === "RUBIKA_EXPERIMENTAL"
                    ? "-1001234567890"
                    : "@mychannel"
                }
                required
                dir="ltr"
                className={`${inputCls} text-left`}
              />
            </label>
          </div>

          {/* فیلدهای اعتبارنامهٔ مخصوص هر پیام‌رسان */}
          {tab === "TELEGRAM" && form.tgMode === "account" ? (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-dashMuted">API ID (تلگرام)</span>
                <input
                  value={form.apiId}
                  onChange={(e) => set("apiId", e.target.value)}
                  placeholder="مثلاً: 12345678"
                  dir="ltr"
                  className={`${inputCls} text-left`}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-dashMuted">API Hash (تلگرام)</span>
                <input
                  value={form.apiHash}
                  onChange={(e) => set("apiHash", e.target.value)}
                  placeholder="رشتهٔ ۳۲ کاراکتری my.telegram.org"
                  dir="ltr"
                  className={`${inputCls} text-left`}
                />
              </label>
              <p className="text-[11px] leading-5 text-dashMuted sm:col-span-2">
                این مقادیر به‌صورت رمزنگاری‌شده در گاوصندوق امن فضای کاری ذخیره می‌شوند و هرگز در مرورگر باقی نمی‌مانند.
              </p>
            </div>
          ) : null}
          {tab === "TELEGRAM" && form.tgMode === "bot" ? (
            <label className="mt-2 block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">توکن ربات BotFather</span>
              <input
                value={form.botToken}
                onChange={(e) => set("botToken", e.target.value)}
                placeholder="123456789:AA... (از @BotFather)"
                required
                dir="ltr"
                className={`${inputCls} text-left`}
              />
            </label>
          ) : null}
          {tab === "BALE" ? (
            <label className="mt-2 block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">توکن ربات بله</span>
              <input
                value={form.baleToken}
                onChange={(e) => set("baleToken", e.target.value)}
                placeholder="توکن ربات بله (از BotFather بله)"
                required
                dir="ltr"
                className={`${inputCls} text-left`}
              />
            </label>
          ) : null}
          {tab === "EITAA" || tab === "RUBIKA_EXPERIMENTAL" ? (
            <label className="mt-2 block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">
                کلید امضای وب‌هوک (اختیاری — برای راستی‌آزمایی فرستنده)
              </span>
              <input
                value={form.webhookSecret}
                onChange={(e) => set("webhookSecret", e.target.value)}
                placeholder="رشتهٔ تصادفی دلخواه"
                dir="ltr"
                className={`${inputCls} text-left`}
              />
            </label>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg bg-rose px-3 py-3 text-xs font-bold text-dashBg transition hover:bg-rose/80 disabled:opacity-60"
          >
            <Plus className="size-4" aria-hidden />
            {busy ? "در حال ثبت…" : "ثبت مبدا"}
          </button>
        </form>

        {/* ---------- مبدهای ثبت‌شده این تب + تنظیمات انتقال موازی ---------- */}
        {tabSources.length === 0 ? (
          <EmptyState
            text={`هنوز مبدا برای ${MESSENGER_TABS.find((t) => t.key === tab)?.fa} تعریف نشده است؛ از فرم بالا اولین مبدا را ثبت کنید.`}
          />
        ) : (
          tabSources.map((source) => (
            <SourceCard
              key={source.id}
              wsId={wsId}
              source={source}
              destinations={destinations}
              routes={routes.filter((r) => r.slug.startsWith(`src-${source.id}`))}
              onChanged={reload}
            />
          ))
        )}
      </div>
    </section>
  );
}

/* ---------- کارت هر مبدا: انتخاب مقصدهای موازی + حالت دریافت + سقف فایل + فیلتر ---------- */

/** یک ردیف جایگزینی هوشمند: مبدأ (متن/آیدی/هشتگ) → جایگزین (خالی = حذف کامل) */
interface ReplaceRow {
  id: number;
  from: string;
  to: string;
}

let replaceRowSeq = 1;

function SourceCard({
  wsId,
  source,
  destinations,
  routes,
  onChanged,
}: {
  wsId: string;
  source: Source;
  destinations: Destination[];
  routes: Route[];
  onChanged: () => void;
}) {
  /** حالت‌های رباتی آرشیو قدیمی نمی‌خوانند — محدودیت واقعی سکو */
  const archiveCapable = source.source_kind !== "TELEGRAM_BOT_CHANNEL" && source.source_kind !== "BALE_BOT_CHANNEL";

  const [selDests, setSelDests] = useState<string[]>([]);
  const [mode, setMode] = useState<"live" | "archive">("live");
  const [startMsg, setStartMsg] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [maxFileMb, setMaxFileMb] = useState("");
  const [mediaKinds, setMediaKinds] = useState<string[]>([]);
  const [allowedKeywords, setAllowedKeywords] = useState("");
  const [bannedKeywords, setBannedKeywords] = useState("");
  const [removeWords, setRemoveWords] = useState("");
  const [dropLinks, setDropLinks] = useState(false);
  const [dropHashtags, setDropHashtags] = useState(false);
  /** P2-NEXT-004: ردیف‌های جایگزینی هوشمند زیر فیلتر محتوای هر مبدأ */
  const [replaceRows, setReplaceRows] = useState<ReplaceRow[]>([]);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  const splitWords = (value: string) =>
    value.split(/[،,]/).map((w) => w.trim()).filter(Boolean);

  /** ساخت filter_ast واقعی برای موتور قواعد (content_kind_in / keyword_any / NOT / ALL) */
  const buildFilterAst = (): Record<string, unknown> => {
    const children: Record<string, unknown>[] = [];
    if (mediaKinds.length > 0 && mediaKinds.length < MEDIA_KINDS.length)
      children.push({ op: "content_kind_in", value: mediaKinds });
    const allowed = splitWords(allowedKeywords);
    if (allowed.length) children.push({ op: "keyword_any", value: allowed });
    const banned = splitWords(bannedKeywords);
    if (banned.length) children.push({ op: "NOT", children: [{ op: "keyword_any", value: banned }] });
    if (dropLinks) children.push({ op: "NOT", children: [{ op: "has_link" }] });
    if (dropHashtags) children.push({ op: "NOT", children: [{ op: "has_hashtag" }] });
    if (children.length === 0) return {};
    if (children.length === 1) return children[0];
    return { op: "ALL", children };
  };

  /** ساخت transform_rules واقعی (strip_phrases + replace_pairs) + پنجرهٔ آرشیو و سقف فایل */
  const buildTransform = (): Record<string, unknown> => {
    const transform: Record<string, unknown> = {};
    const strip = splitWords(removeWords);
    if (strip.length) transform.strip_phrases = strip;
    const pairs = replaceRows
      .map((r) => ({ from: r.from.trim(), to: r.to.trim() }))
      .filter((p) => p.from.length > 0);
    if (pairs.length) transform.replace_pairs = pairs;
    if (mode === "archive")
      transform.archive_window = {
        start_message_id: startMsg.trim() ? Number(startMsg.trim()) : null,
        from_datetime: fromDate || null,
        until_datetime: toDate || null,
      };
    if (maxFileMb.trim()) transform.max_media_mb = Number(maxFileMb.trim());
    return transform;
  };

  /** P2-NEXT-004: حذف نرم مبدا با تأییدیه — PATCH is_active=false */
  const removeSource = async () => {
    setBusy(true);
    setErr("");
    try {
      await updateSource(wsId, source.id, { is_active: false });
      setConfirmingDelete(false);
      onChanged();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "خطا در حذف مبدا");
    } finally {
      setBusy(false);
    }
  };

  const addReplaceRow = () =>
    setReplaceRows((prev) => [...prev, { id: replaceRowSeq++, from: "", to: "" }]);
  const removeReplaceRow = (id: number) =>
    setReplaceRows((prev) => prev.filter((r) => r.id !== id));
  const setReplaceRow = (id: number, key: "from" | "to", value: string) =>
    setReplaceRows((prev) => prev.map((r) => (r.id === id ? { ...r, [key]: value } : r)));

  const activateTransfer = async () => {
    setBusy(true);
    setErr("");
    setOk("");
    try {
      await createRoute(wsId, {
        slug: `src-${source.id}-${Date.now().toString(36)}`,
        display_name: `${source.display_title} → ${selDests.length} مقصد`,
        route_mode: "RULES",
        automation_level: "DRAFT_ONLY",
        source_ids: [source.id],
        destination_ids: selDests,
        filter_ast: buildFilterAst(),
        transform_rules: buildTransform(),
        daily_post_cap: 50,
      });
      setOk(
        `مسیر انتقال موازی از «${source.display_title}» به ${selDests.length} مقصد ساخته شد (حالت ${
          mode === "live" ? "زنده" : "آرشیو"
        }).`,
      );
      setSelDests([]);
      onChanged();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "خطا در ساخت مسیر انتقال");
    } finally {
      setBusy(false);
    }
  };

  const toggleRoute = async (route: Route) => {
    setBusy(true);
    setErr("");
    try {
      await updateRoute(wsId, route.id, { is_enabled: !route.is_enabled });
      onChanged();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "خطا در تغییر وضعیت مسیر");
    } finally {
      setBusy(false);
    }
  };

  const toggleMedia = (key: string, checked: boolean) =>
    setMediaKinds((prev) => (checked ? [...prev, key] : prev.filter((x) => x !== key)));

  return (
    <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold">{source.display_title}</h3>
          <p className="mt-0.5 truncate text-[11px] text-dashMuted" dir="auto">
            {KIND_FA[source.source_kind] ?? source.source_kind} — {source.canonical_channel_id}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
              source.is_active ? "bg-mint/10 text-mint" : "bg-lemon/10 text-lemon"
            }`}
          >
            {source.is_active ? "فعال" : "غیرفعال"}
          </span>
          {confirmingDelete ? (
            <>
              <button
                type="button"
                onClick={removeSource}
                disabled={busy}
                className="flex items-center gap-1.5 rounded-lg bg-rose px-3 py-1.5 text-[11px] font-bold text-dashBg transition disabled:opacity-60"
              >
                <Trash2 className="size-3.5" aria-hidden />
                تأیید حذف
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="rounded-lg border border-dashLine px-3 py-1.5 text-[11px] font-bold text-dashMuted"
              >
                انصراف
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              aria-label={`حذف مبدا ${source.display_title}`}
              className="flex items-center gap-1.5 rounded-lg border border-dashLine bg-dashSurface2 px-3 py-1.5 text-[11px] font-bold text-rose transition hover:border-rose/40"
            >
              <Trash2 className="size-3.5" aria-hidden />
              حذف
            </button>
          )}
        </div>
      </div>

      {err ? (
        <div className="mt-3">
          <ErrorNote text={err} />
        </div>
      ) : null}
      {ok ? (
        <div className="mt-3">
          <SuccessNote text={ok} />
        </div>
      ) : null}

      {/* مقصدهای موازی — دقیقاً زیر هر مبدا */}
      <div className="mt-4">
        <p className="flex items-center gap-1.5 text-[11px] font-bold text-dashMuted">
          <Send className="size-3.5" aria-hidden />
          مقصدهای موازی (هم‌زمان به چند مقصد ارسال کنید)
        </p>
        {destinations.length === 0 ? (
          <p className="mt-2 text-xs text-dashMuted">
            هنوز مقصدی تعریف نشده است؛ از منوی «مقصد پیام» مقصدها را بسازید.
          </p>
        ) : (
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {destinations.map((d) => (
              <label
                key={d.id}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-dashLine px-3 py-2 text-xs transition has-checked:border-lavender has-checked:bg-lavender/10"
              >
                <input
                  type="checkbox"
                  checked={selDests.includes(d.id)}
                  onChange={(e) =>
                    setSelDests((prev) =>
                      e.target.checked ? [...prev, d.id] : prev.filter((x) => x !== d.id),
                    )
                  }
                  className="size-4 shrink-0 accent-[#a78bfa]"
                  aria-label={`${PLATFORM_FA[d.platform]} — ${d.display_name}`}
                />
                <span className="min-w-0 flex-1 truncate">
                  {PLATFORM_FA[d.platform]} — {d.display_name}
                  <span className="ms-1 text-[10px] text-dashMuted" dir="ltr">
                    {d.canonical_chat_id}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* حالت دریافت پست */}
      <fieldset className="mt-4">
        <legend className="text-[11px] font-bold text-dashMuted">حالت دریافت پست</legend>
        <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-dashLine px-3 py-2.5 text-xs transition has-checked:border-lavender has-checked:bg-lavender/10">
            <input
              type="radio"
              name={`mode-${source.id}`}
              checked={mode === "live"}
              onChange={() => setMode("live")}
              className="mt-0.5 size-4 accent-[#a78bfa]"
            />
            <span>
              <span className="block font-semibold">
                <Clock className="ms-1 inline size-3.5 text-mint" aria-hidden />
                زنده — فقط پست‌های جدید
              </span>
              <span className="mt-0.5 block text-[10px] text-dashMuted">از لحظهٔ فعال‌سازی به بعد</span>
            </span>
          </label>
          <label
            className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-xs transition ${
              archiveCapable
                ? "cursor-pointer border-dashLine has-checked:border-lavender has-checked:bg-lavender/10"
                : "cursor-not-allowed border-dashLine opacity-60"
            }`}
            title={archiveCapable ? undefined : "خواندن آرشیو قدیمی در حالت ربات ممکن نیست"}
          >
            <input
              type="radio"
              name={`mode-${source.id}`}
              checked={mode === "archive"}
              onChange={() => archiveCapable && setMode("archive")}
              disabled={!archiveCapable}
              className="mt-0.5 size-4 accent-[#a78bfa]"
            />
            <span>
              <span className="block font-semibold">
                <Archive className="ms-1 inline size-3.5 text-sky" aria-hidden />
                آرشیو کانال
              </span>
              <span className="mt-0.5 block text-[10px] text-dashMuted">
                {archiveCapable
                  ? "شروع از شمارهٔ پیام مشخص + بازهٔ زمانی"
                  : "خواندن آرشیو قدیمی در حالت ربات ممکن نیست"}
              </span>
            </span>
          </label>
        </div>
        {mode === "archive" ? (
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">شروع از شمارهٔ پیام</span>
              <input
                value={startMsg}
                onChange={(e) => setStartMsg(e.target.value.replace(/[^0-9]/g, ""))}
                placeholder="مثلاً: 120"
                dir="ltr"
                className={`${inputCls} text-left`}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">از تاریخ</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className={`${inputCls} text-left`}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">تا تاریخ</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className={`${inputCls} text-left`}
              />
            </label>
          </div>
        ) : null}
      </fieldset>

      {/* سقف حجم فایل */}
      <label className="mt-3 block sm:max-w-[240px]">
        <span className="mb-1 block text-[11px] font-bold text-dashMuted">سقف حجم فایل (مگابایت)</span>
        <input
          value={maxFileMb}
          onChange={(e) => setMaxFileMb(e.target.value.replace(/[^0-9]/g, ""))}
          placeholder="مثلاً: 50 — خالی یعنی بدون سقف"
          dir="ltr"
          className={`${inputCls} text-left`}
        />
      </label>

      {/* فیلتر محتوای مستقل برای هر مبدأ */}
      <fieldset className="mt-4 rounded-lg border border-dashLine p-3">
        <legend className="flex items-center gap-1.5 px-1 text-[11px] font-bold text-dashMuted">
          <Filter className="size-3.5" aria-hidden />
          فیلتر محتوای این مبدا
        </legend>

        <p className="text-[11px] font-bold text-dashMuted">نوع رسانه (خالی = همه)</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {MEDIA_KINDS.map((m) => (
            <label
              key={m.key}
              className="flex cursor-pointer items-center gap-1.5 rounded-full border border-dashLine px-3 py-1.5 text-[11px] transition has-checked:border-lavender has-checked:bg-lavender/10"
            >
              <input
                type="checkbox"
                checked={mediaKinds.includes(m.key)}
                onChange={(e) => toggleMedia(m.key, e.target.checked)}
                className="size-3.5 accent-[#a78bfa]"
              />
              {m.fa}
            </label>
          ))}
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-dashMuted">
              <Search className="ms-0.5 inline size-3" aria-hidden /> کلمات کلیدی مجاز (با «،» جدا کنید)
            </span>
            <input
              value={allowedKeywords}
              onChange={(e) => setAllowedKeywords(e.target.value)}
              placeholder="مثلاً: خبر، اورژانس — خالی = همه"
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-dashMuted">کلمات کلیدی ممنوع</span>
            <input
              value={bannedKeywords}
              onChange={(e) => setBannedKeywords(e.target.value)}
              placeholder="پیام‌های شامل این کلمات ارسال نمی‌شوند"
              className={inputCls}
            />
          </label>
        </div>

        <label className="mt-2 block">
          <span className="mb-1 block text-[11px] font-bold text-dashMuted">
            <Trash2 className="ms-0.5 inline size-3" aria-hidden /> حذف کلمات از متن (با «،» جدا کنید)
          </span>
          <input
            value={removeWords}
            onChange={(e) => setRemoveWords(e.target.value)}
            placeholder="کلماتی که پیش از ارسال از متن حذف می‌شوند"
            className={inputCls}
          />
        </label>

        {/* جایگزینی هوشمند (Find & Replace) — P2-NEXT-004 */}
        <div className="mt-3 rounded-lg border border-dashLine bg-dashSurface2/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[11px] font-bold text-dashMuted">
              <Repeat className="size-3.5 text-violet" aria-hidden />
              جایگزینی هوشمند (متن / آیدی / هشتگ)
            </p>
            <button
              type="button"
              onClick={addReplaceRow}
              className="flex items-center gap-1 rounded-lg bg-violet/15 px-2.5 py-1.5 text-[11px] font-bold text-violet transition hover:bg-violet/25"
            >
              <Plus className="size-3.5" aria-hidden />
              افزودن ردیف
            </button>
          </div>
          {replaceRows.length === 0 ? (
            <p className="mt-2 text-[11px] leading-5 text-dashMuted">
              ردیفی نیست؛ «افزودن ردیف» را بزنید تا مثلاً @old_channel → @my_channel یا #قدیمی → #جدید
              تعریف کنید (جایگزین خالی یعنی حذف کامل).
            </p>
          ) : (
            <div className="mt-2 space-y-2">
              {replaceRows.map((row) => (
                <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-1.5">
                  <input
                    value={row.from}
                    onChange={(e) => setReplaceRow(row.id, "from", e.target.value)}
                    placeholder="مبدأ (متن/آیدی/هشتگ)"
                    dir="auto"
                    className={inputCls}
                    aria-label={`عبارت مبدأ ردیف ${row.id}`}
                  />
                  <span className="text-[11px] font-bold text-dashMuted" aria-hidden>
                    ←
                  </span>
                  <input
                    value={row.to}
                    onChange={(e) => setReplaceRow(row.id, "to", e.target.value)}
                    placeholder="جایگزین (خالی = حذف کامل)"
                    dir="auto"
                    className={inputCls}
                    aria-label={`عبارت جایگزین ردیف ${row.id}`}
                  />
                  <button
                    type="button"
                    onClick={() => removeReplaceRow(row.id)}
                    aria-label={`حذف ردیف جایگزینی ${row.id}`}
                    className="flex size-8 items-center justify-center rounded-lg border border-dashLine text-rose transition hover:border-rose/40"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold">
            <input
              type="checkbox"
              checked={dropLinks}
              onChange={(e) => setDropLinks(e.target.checked)}
              className="size-4 accent-[#a78bfa]"
            />
            <Link2 className="size-3.5 text-dashMuted" aria-hidden />
            حذف پیام‌های دارای لینک
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold">
            <input
              type="checkbox"
              checked={dropHashtags}
              onChange={(e) => setDropHashtags(e.target.checked)}
              className="size-4 accent-[#a78bfa]"
            />
            <Hash className="size-3.5 text-dashMuted" aria-hidden />
            حذف پیام‌های دارای هشتگ
          </label>
        </div>
      </fieldset>

      <button
        type="button"
        onClick={activateTransfer}
        disabled={busy || selDests.length === 0}
        className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg bg-rose px-3 py-3 text-xs font-bold text-dashBg transition hover:bg-rose/80 disabled:opacity-50"
      >
        <Send className="size-4" aria-hidden />
        {busy ? "در حال ساخت مسیر…" : "فعال‌سازی انتقال موازی"}
      </button>

      {/* مسیرهای ساخته‌شدهٔ این مبدا */}
      {routes.length > 0 ? (
        <div className="mt-4 border-t border-dashLine pt-3">
          <p className="text-[11px] font-bold text-dashMuted">مسیرهای انتقال این مبدا</p>
          <ul className="mt-2 space-y-1.5">
            {routes.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-dashSurface2 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{r.display_name}</p>
                  <p className="mt-0.5 text-[10px] text-dashMuted">
                    سقف روزانه: {r.daily_post_cap} پیام — حالت: {r.route_mode === "COPY" ? "کپی" : r.route_mode === "RULES" ? "قواعد" : "هوشمند"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleRoute(r)}
                  disabled={busy}
                  className={`flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold transition disabled:opacity-50 ${
                    r.is_enabled ? "bg-mint/10 text-mint" : "bg-dashSurface2 text-dashMuted ring-1 ring-dashLine"
                  }`}
                >
                  <Power className="size-3" aria-hidden />
                  {r.is_enabled ? "روشن" : "خاموش"}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/* ============================================================
   نمای «مقصد پیام» — ساخت / مشاهده / ویرایش / حذف
   ============================================================ */

export function DestinationsView({ wsId }: { wsId: string }) {
  const [tab, setTab] = useState<MessengerKey>("TELEGRAM");
  const [items, setItems] = useState<Destination[]>([]);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", chatId: "", token: "", backlog: "NEW_ONLY" });

  const reload = useCallback(() => {
    setErr("");
    listDestinations(wsId)
      .then((d) => setItems(d.items))
      .catch((e) => setErr(e instanceof ApiError ? e.message : "خطا در بارگذاری فهرست مقصدها"));
  }, [wsId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const tabItems = items.filter((d) => d.platform === tab);

  const submitDestination = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setNote("");
    try {
      const name = form.name.trim();
      // اعتبارنامه ابتدا در گاوصندوق امن ذخیره می‌شود؛ فقط شناسهٔ آن به مقصد متصل می‌شود.
      const secret = await createSecret(
        wsId,
        PLATFORM_SECRET_KIND[tab],
        `${PLATFORM_FA[tab]} — ${name}`,
        form.token.trim(),
      );
      await createDestination(wsId, {
        platform: tab,
        display_name: name,
        canonical_chat_id: form.chatId.trim(),
        secret_id: secret.id,
        backlog_mode: form.backlog === "INCLUDE_BACKLOG" ? "INCLUDE_BACKLOG" : "NEW_ONLY",
      });
      setNote(`مقصد «${PLATFORM_FA[tab]} — ${name}» ثبت شد؛ توکن آن در گاوصندوق امن ذخیره شد.`);
      setForm({ name: "", chatId: "", token: "", backlog: "NEW_ONLY" });
      reload();
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "خطا در ثبت مقصد");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h2 className="text-base font-bold">مقصد پیام</h2>
      <p className="mt-1 text-xs leading-5 text-dashMuted">
        مقصدهای ارسال را برای هر پیام‌رسان بسازید، ویرایش یا حذف کنید؛ توکن‌ها به‌صورت رمزنگاری‌شده نگهداری می‌شوند.
      </p>

      <div className="mt-4">
        <MessengerTabs
          tab={tab}
          onChange={(key) => {
            setTab(key);
            setErr("");
            setNote("");
            setForm({ name: "", chatId: "", token: "", backlog: "NEW_ONLY" });
          }}
        />
      </div>

      {err ? (
        <div className="mt-3">
          <ErrorNote text={err} />
        </div>
      ) : null}
      {note ? (
        <div className="mt-3">
          <SuccessNote text={note} />
        </div>
      ) : null}

      <div className="mt-4 space-y-4">
        {/* فرم افزودن مقصد */}
        <form onSubmit={submitDestination} className="rounded-xl border border-dashLine bg-dashSurface p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Send className="size-4 text-sky" aria-hidden />
            افزودن مقصد در {MESSENGER_TABS.find((t) => t.key === tab)?.fa}
          </h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">نام مقصد (نمایشی)</span>
              <input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="مثلاً: کانال فروش"
                required
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">شناسهٔ کانال / چت مقصد</span>
              <input
                value={form.chatId}
                onChange={(e) => setForm((f) => ({ ...f, chatId: e.target.value }))}
                placeholder="@mychannel یا -1001234567890"
                required
                dir="ltr"
                className={`${inputCls} text-left`}
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">
                توکن / کلید API پیام‌رسان
              </span>
              <input
                value={form.token}
                onChange={(e) => setForm((f) => ({ ...f, token: e.target.value }))}
                placeholder={
                  tab === "EITAA"
                    ? "کلید ایتایار (Eitaa API)"
                    : tab === "RUBIKA_EXPERIMENTAL"
                      ? "توکن ربات روبیکا"
                      : "توکن ربات (BotFather)"
                }
                required
                dir="ltr"
                className={`${inputCls} text-left`}
              />
              <span className="mt-1 block text-[10px] text-dashMuted">
                پس از ثبت، مقدار خام بلافاصله به گاوصندوق رمزنگاری‌شدهٔ فضای کاری منتقل می‌شود.
              </span>
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">وضعیت دریافت آرشیو مقصد</span>
              <select
                value={form.backlog}
                onChange={(e) => setForm((f) => ({ ...f, backlog: e.target.value }))}
                className={inputCls}
              >
                <option value="NEW_ONLY">فقط پیام‌های جدید (زنده)</option>
                <option value="INCLUDE_BACKLOG">شامل عقب‌افتادگی‌ها (بازپخش صف)</option>
              </select>
            </label>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg bg-rose px-3 py-3 text-xs font-bold text-dashBg transition hover:bg-rose/80 disabled:opacity-60"
          >
            <Plus className="size-4" aria-hidden />
            {busy ? "در حال ثبت…" : "ثبت مقصد"}
          </button>
        </form>

        {/* فهرست مقصدهای این پیام‌رسان */}
        {tabItems.length === 0 ? (
          <EmptyState
            text={`هنوز مقصدی برای ${MESSENGER_TABS.find((t) => t.key === tab)?.fa} ثبت نشده است.`}
          />
        ) : (
          tabItems.map((d) => (
            <DestinationCard key={d.id} wsId={wsId} destination={d} onChanged={reload} />
          ))
        )}
      </div>
    </section>
  );
}

/* ---------- کارت مقصد با ویرایش درجا و حذف نرم ---------- */

function DestinationCard({
  wsId,
  destination,
  onChanged,
}: {
  wsId: string;
  destination: Destination;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [name, setName] = useState(destination.display_name);
  const [backlog, setBacklog] = useState(destination.backlog_mode);
  const [enabled, setEnabled] = useState(destination.is_enabled);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const saveEdit = async () => {
    setBusy(true);
    setErr("");
    try {
      await updateDestination(wsId, destination.id, {
        display_name: name.trim(),
        backlog_mode: backlog,
        ...(enabled !== destination.is_enabled ? { is_enabled: enabled } : {}),
      });
      setEditing(false);
      onChanged();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "خطا در ویرایش مقصد");
    } finally {
      setBusy(false);
    }
  };

  const removeDestination = async () => {
    setBusy(true);
    setErr("");
    try {
      await updateDestination(wsId, destination.id, { is_archived: true });
      setConfirming(false);
      onChanged();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "خطا در حذف مقصد");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold">
            {PLATFORM_FA[destination.platform]} — {destination.display_name}
          </h3>
          <p className="mt-0.5 truncate text-[11px] text-dashMuted" dir="auto">
            شناسهٔ چت: <span dir="ltr">{destination.canonical_chat_id}</span>
            {" — "}
            {destination.backlog_mode === "NEW_ONLY" ? "فقط پیام‌های جدید" : "شامل عقب‌افتادگی‌ها"}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <span
            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
              destination.is_enabled ? "bg-mint/10 text-mint" : "bg-lemon/10 text-lemon"
            }`}
          >
            {destination.is_enabled ? "فعال" : "متوقف"}
          </span>
          <span
            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
              destination.publish_verified_at ? "bg-sky/10 text-sky" : "bg-dashSurface2 text-dashMuted"
            }`}
          >
            {destination.publish_verified_at ? "تأیید انتشار دارد" : "تأیید انتشار ندارد"}
          </span>
        </div>
      </div>

      {err ? (
        <div className="mt-3">
          <ErrorNote text={err} />
        </div>
      ) : null}

      {editing ? (
        <div className="mt-3 space-y-2 rounded-lg bg-dashSurface2 p-3">
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-dashMuted">نام نمایشی مقصد</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-dashMuted">دریافت آرشیو</span>
            <select value={backlog} onChange={(e) => setBacklog(e.target.value as typeof backlog)} className={inputCls}>
              <option value="NEW_ONLY">فقط پیام‌های جدید (زنده)</option>
              <option value="INCLUDE_BACKLOG">شامل عقب‌افتادگی‌ها (بازپخش صف)</option>
            </select>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="size-4 accent-[#a78bfa]"
            />
            ارسال به این مقصد روشن باشد
            <span className="text-[10px] font-normal text-dashMuted">
              (فعال‌سازی نیازمند تأیید انتشار از طریق آزمون ارسال است)
            </span>
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={saveEdit}
              disabled={busy || !name.trim()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose px-3 py-2.5 text-xs font-bold text-dashBg transition hover:bg-rose/80 disabled:opacity-60"
            >
              <CheckCircle2 className="size-4" aria-hidden />
              ذخیرهٔ تغییرات
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setName(destination.display_name);
                setBacklog(destination.backlog_mode);
                setEnabled(destination.is_enabled);
                setErr("");
              }}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-dashLine bg-dashSurface px-4 py-2.5 text-xs font-bold text-dashMuted"
            >
              <X className="size-4" aria-hidden />
              انصراف
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex items-center gap-1.5 rounded-lg border border-dashLine bg-dashSurface px-3 py-2 text-[11px] font-bold text-dashInk transition hover:border-lavender"
          >
            <Pencil className="size-3.5" aria-hidden />
            ویرایش
          </button>
          {confirming ? (
            <>
              <button
                type="button"
                onClick={removeDestination}
                disabled={busy}
                className="flex items-center gap-1.5 rounded-lg bg-rose px-3 py-2 text-[11px] font-bold text-dashBg transition disabled:opacity-60"
              >
                <Trash2 className="size-3.5" aria-hidden />
                تأیید حذف
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="rounded-lg border border-dashLine px-3 py-2 text-[11px] font-bold text-dashMuted"
              >
                انصراف
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="flex items-center gap-1.5 rounded-lg border border-dashLine bg-dashSurface px-3 py-2 text-[11px] font-bold text-rose transition hover:border-rose/40"
            >
              <Trash2 className="size-3.5" aria-hidden />
              حذف
            </button>
          )}
        </div>
      )}
    </div>
  );
}
