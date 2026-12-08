"use client";

/**
 * نماهای تکمیلی بخش «ارسال پیام‌ها» — P2-NEXT-003 → P2-NEXT-004.
 *
 * - قالب‌بندی پیام (?view=formatting) — نسخهٔ کامل P2-NEXT-004:
 *   سرآیند/پاورقی با متغیرهای {channel} {date} {link} و دکمه‌های درج سریع؛
 *   روش تبدیل به تفکیک پیام‌رسان (تلگرام/ایتا/بله/روبیکا — حفظ بولد/ایتالیک/لینک
 *   یا متن ساده)؛ تنظیمات پاک‌سازی خودکار (حذف لینک/آیدی/هشتگ/خطوط خالی)؛
 *   قوانین جایگزینی سراسری؛ واترمارک متنی/تصویری (متن، موقعیت، شفافیت)؛
 *   پیش‌نمایش زندهٔ کنار هم: «متن اصلی نمونه» در برابر «خروجی نهایی تبدیل‌شده».
 * - استودیو هوشمند (?view=ai-studio): اسکلت آمادهٔ گام بعدی.
 * - لاگ و وضعیت ارسال (?view=logs): دادهٔ واقعی گزارش اجرای خودکار مسیرها؛
 *   P2-NEXT-005: فیلتر روی هر مقصد + فیلتر خودکار ?dest= از دکمهٔ «مشاهدهٔ گزارش».
 */

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Sparkles,
  Type,
  ListOrdered,
  Wand2,
  ScrollText,
  Clock,
  Send,
  Eye,
  BadgePercent,
  Repeat,
  Droplets,
  Braces,
  Filter,
  X,
} from "lucide-react";
import { EmptyState } from "@/lib/dash";
import {
  ApiError,
  automatedRuns,
  listSecrets,
  listDestinations,
  type AutomatedRun,
  type Destination,
} from "@/lib/api";

const inputCls =
  "w-full rounded-lg border border-dashLine bg-dashSurface2 px-3 py-2.5 text-xs text-dashInk outline-none transition focus:border-lavender";

/* ============================================================
   قالب‌بندی پیام — نسخهٔ کامل P2-NEXT-004
   ============================================================ */

const SAMPLE_TEXT = "📢 تخفیف ویژهٔ پایان فصل\nهمهٔ محصولات فروشگاه تا ۴۰٪ تخفیف دارند.\nتا پایان هفته فرصت دارید!\n\n@old_channel | #قدیمی\nhttps://example.com/sale";

const VARIABLES: { token: string; fa: string }[] = [
  { token: "{channel}", fa: "نام کانال مبدأ" },
  { token: "{date}", fa: "تاریخ امروز" },
  { token: "{link}", fa: "لینک منبع" },
];

/** روش تبدیل به تفکیک پیام‌رسان — مطابق ماتریس قابلیت‌ها */
const CONVERSION_MODES: { key: string; fa: string; desc: string }[] = [
  { key: "keep-rich", fa: "حفظ بولد/ایتالیک/لینک", desc: "رسانه‌های غنی (مارک‌داون/HTML) به‌صورت کامل منتقل می‌شوند — تلگرام" },
  { key: "plain", fa: "متن ساده", desc: "همهٔ قالب‌بندی‌ها به متن خالص تبدیل می‌شوند — ایتا/بله" },
  { key: "safe-plain", fa: "متن سادهٔ ایمن", desc: "نمادهای قالب‌بندی حذف و کاراکترهای ناامن پاک‌سازی می‌شوند — روبیکا" },
];

const WATERMARK_POSITIONS: { key: string; fa: string }[] = [
  { key: "top-right", fa: "بالا-راست" },
  { key: "top-left", fa: "بالا-چپ" },
  { key: "bottom-right", fa: "پایین-راست" },
  { key: "bottom-left", fa: "پایین-چپ" },
  { key: "center", fa: "مرکز" },
];

interface GlobalReplaceRow {
  id: number;
  from: string;
  to: string;
}
let globalReplaceSeq = 1;

/** تاریخ امروز شمسی برای متغیر {date} */
function todayFa(): string {
  return new Date().toLocaleDateString("fa-IR");
}

export function FormattingView() {
  const [text, setText] = useState(SAMPLE_TEXT);
  // سرآیند و پاورقی/امضای کانال
  const [header, setHeader] = useState("🛍 {channel}");
  const [footer, setFooter] = useState("— {link} | {date}");
  // روش تبدیل به تفکیک پیام‌رسان
  const [conversion, setConversion] = useState("keep-rich");
  // تنظیمات پاک‌سازی خودکار
  const [stripLinks, setStripLinks] = useState(false);
  const [stripMentions, setStripMentions] = useState(true);
  const [stripHashtags, setStripHashtags] = useState(false);
  const [collapseBlank, setCollapseBlank] = useState(true);
  // قوانین جایگزینی سراسری
  const [replaceRows, setReplaceRows] = useState<GlobalReplaceRow[]>([
    { id: globalReplaceSeq++, from: "@old_channel", to: "@my_channel" },
    { id: globalReplaceSeq++, from: "#قدیمی", to: "#جدید" },
  ]);
  // واترمارک
  const [wmEnabled, setWmEnabled] = useState(false);
  const [wmText, setWmText] = useState("@yourbrand");
  const [wmImage, setWmImage] = useState("");
  const [wmPosition, setWmPosition] = useState("bottom-right");
  const [wmOpacity, setWmOpacity] = useState(60);

  const addRow = () =>
    setReplaceRows((prev) => [...prev, { id: globalReplaceSeq++, from: "", to: "" }]);
  const removeRow = (id: number) => setReplaceRows((prev) => prev.filter((r) => r.id !== id));
  const setRow = (id: number, key: "from" | "to", value: string) =>
    setReplaceRows((prev) => prev.map((r) => (r.id === id ? { ...r, [key]: value } : r)));

  /** درج سریع متغیر در سرآیند/پاورقی */
  const insertInto = (setter: (v: string) => void, current: string, token: string) =>
    setter(`${current}${current && !current.endsWith(" ") ? " " : ""}${token}`);

  /** اعمال قوانین جایگزینی سراسری روی متن */
  const applyReplacements = (body: string): string => {
    let out = body;
    for (const row of replaceRows) {
      const from = row.from.trim();
      if (!from) continue;
      out = out.split(from).join(row.to.trim());
    }
    return out;
  };

  /** پاک‌سازی خودکار بر اساس تنظیمات */
  const applyCleanup = (body: string): string => {
    let out = body;
    if (stripLinks) out = out.replace(/https?:\/\/\S+/g, "");
    if (stripMentions) out = out.replace(/(?<!\w)@\w+/g, "");
    if (stripHashtags) out = out.replace(/(?<!\w)#[\u0600-\u06FFa-zA-Z0-9_]+/g, "");
    if (collapseBlank) out = out.replace(/\n{3,}/g, "\n\n");
    return out.trim();
  };

  /** روش تبدیل به تفکیک پیام‌رسان */
  const applyConversion = (body: string): string => {
    if (conversion === "plain") return body.replace(/[*_`~]/g, "");
    if (conversion === "safe-plain")
      // نمادهای قالب‌بندی + کاراکترهای کنترلی نامعتبر حذف می‌شوند
      return body.replace(/[*_`~\[\]()]/g, "").replace(/[\u200B-\u200D\uFEFF]/g, "");
    return body; // keep-rich: بولد/ایتالیک/لینک دست‌نخورده می‌مانند
  };

  /** واترمارک متنی روی متن (نمایشی): برچسب در موقعیت انتخابی */
  const applyWatermark = (body: string): string => {
    if (!wmEnabled) return body;
    const tag = wmText.trim() || wmImage.trim();
    if (!tag) return body;
    const line = `«${tag}»`;
    if (wmPosition === "top-right" || wmPosition === "top-left") return `${line}\n${body}`;
    if (wmPosition === "center") return `${body.split("\n").slice(0, 1)[0]}\n${line}\n${body.split("\n").slice(1).join("\n")}`;
    return `${body}\n${line}`;
  };

  /** رندر متغیرها در سرآیند/پاورقی — همهٔ رخدادها جایگزین می‌شوند */
  const renderVars = (pattern: string): string =>
    pattern
      .replaceAll("{channel}", "کانال فروش")
      .replaceAll("{date}", todayFa())
      .replaceAll("{link}", "example.com/sale");

  /** خروجی نهایی تبدیل‌شده — با هر تغییری فوراً به‌روز می‌شود */
  const output = useMemo(() => {
    const cleaned = applyConversion(applyCleanup(applyReplacements(text)));
    const body = applyWatermark(cleaned);
    const head = renderVars(header);
    const foot = renderVars(footer);
    return [head, body, foot].filter((part) => part.trim()).join("\n\n");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, header, footer, conversion, stripLinks, stripMentions, stripHashtags, collapseBlank, replaceRows, wmEnabled, wmText, wmImage, wmPosition]);

  /** درصdT شفافیت واترمارک به‌صورت نمایشی */
  const wmOpacityStyle = wmEnabled ? { opacity: Math.max(0.15, wmOpacity / 100) } : undefined;

  return (
    <section>
      <h2 className="flex items-center gap-2 text-base font-bold">
        <Type className="size-4 text-rose" aria-hidden />
        قالب‌بندی پیام
      </h2>
      <p className="mt-1 text-xs leading-5 text-dashMuted">
        سرآیند، پاورقی، روش تبدیل به تفکیک پیام‌رسان، پاک‌سازی خودکار، جایگزینی سراسری و
        واترمارک — همه با پیش‌نمایش زندهٔ کنار هم.
      </p>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        {/* ستون تنظیمات */}
        <div className="space-y-4">
          {/* متن نمونهٔ مبدأ */}
          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Wand2 className="size-4 text-sky" aria-hidden />
              متن نمونهٔ مبدأ
            </h3>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={7}
              className={`${inputCls} mt-3 leading-6`}
              aria-label="متن نمونه برای پیش‌نمایش"
            />
          </div>

          {/* سرآیند و پاورقی با متغیرها */}
          <div className="space-y-3 rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="text-sm font-bold">سرآیند (Header) و پاورقی / امضای کانال</h3>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">سرآیند هر پیام</span>
              <div className="flex gap-2">
                <input value={header} onChange={(e) => setHeader(e.target.value)} className={inputCls} dir="auto" />
                <div className="flex shrink-0 gap-1">
                  {VARIABLES.map((v) => (
                    <button
                      key={v.token}
                      type="button"
                      onClick={() => insertInto(setHeader, header, v.token)}
                      title={`درج ${v.fa}`}
                      className="flex size-9 items-center justify-center rounded-lg border border-dashLine bg-dashSurface2 text-[10px] font-bold text-lavender transition hover:border-lavender/40"
                    >
                      <Braces className="size-3.5" aria-hidden />
                    </button>
                  ))}
                </div>
              </div>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">پاورقی / امضای کانال</span>
              <div className="flex gap-2">
                <input value={footer} onChange={(e) => setFooter(e.target.value)} className={inputCls} dir="auto" />
                <div className="flex shrink-0 gap-1">
                  {VARIABLES.map((v) => (
                    <button
                      key={v.token}
                      type="button"
                      onClick={() => insertInto(setFooter, footer, v.token)}
                      title={`درج ${v.fa}`}
                      className="flex size-9 items-center justify-center rounded-lg border border-dashLine bg-dashSurface2 text-[10px] font-bold text-lavender transition hover:border-lavender/40"
                    >
                      <Braces className="size-3.5" aria-hidden />
                    </button>
                  ))}
                </div>
              </div>
            </label>
            <p className="text-[10px] leading-5 text-dashMuted">
              متغیرها: {VARIABLES.map((v) => `${v.token} (${v.fa})`).join(" — ")}
            </p>
          </div>

          {/* روش تبدیل به تفکیک پیام‌رسان */}
          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="text-sm font-bold">روش تبدیل قالب‌بندی به تفکیک پیام‌رسان</h3>
            <div className="mt-3 space-y-1.5">
              {CONVERSION_MODES.map((m) => (
                <label
                  key={m.key}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-xs transition ${
                    conversion === m.key ? "border-lavender bg-lavender/10" : "border-dashLine"
                  }`}
                >
                  <input
                    type="radio"
                    name="conversion-mode"
                    checked={conversion === m.key}
                    onChange={() => setConversion(m.key)}
                    className="mt-0.5 size-4 shrink-0 accent-[#a78bfa]"
                  />
                  <span>
                    <span className="block font-bold">{m.fa}</span>
                    <span className="mt-0.5 block text-[10px] leading-4 text-dashMuted">{m.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* تنظیمات پاک‌سازی خودکار */}
          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="text-sm font-bold">تنظیمات پاک‌سازی خودکار</h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(
                [
                  { on: stripLinks, set: setStripLinks, fa: "حذف لینک‌ها" },
                  { on: stripMentions, set: setStripMentions, fa: "حذف آیدی‌ها" },
                  { on: stripHashtags, set: setStripHashtags, fa: "حذف هشتگ‌ها" },
                  { on: collapseBlank, set: setCollapseBlank, fa: "حذف خطوط خالی اضافی" },
                ] as { on: boolean; set: (v: boolean) => void; fa: string }[]
              ).map((c) => (
                <label key={c.fa} className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashLine px-3 py-2.5 text-[11px] font-semibold transition has-checked:border-mint has-checked:bg-mint/10">
                  <input
                    type="checkbox"
                    checked={c.on}
                    onChange={(e) => c.set(e.target.checked)}
                    className="size-4 accent-[#6ee7b7]"
                  />
                  {c.fa}
                </label>
              ))}
            </div>
          </div>

          {/* قوانین جایگزینی سراسری */}
          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Repeat className="size-4 text-violet" aria-hidden />
                قوانین جایگزینی سراسری
              </h3>
              <button
                type="button"
                onClick={addRow}
                className="flex items-center gap-1 rounded-lg bg-violet/15 px-2.5 py-1.5 text-[11px] font-bold text-violet transition hover:bg-violet/25"
              >
                <Repeat className="size-3.5" aria-hidden /> افزودن قانون
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {replaceRows.map((row) => (
                <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-1.5">
                  <input
                    value={row.from}
                    onChange={(e) => setRow(row.id, "from", e.target.value)}
                    placeholder="کلمه / آیدی / هشتگ مبدأ"
                    dir="auto"
                    className={inputCls}
                    aria-label={`عبارت مبدأ قانون ${row.id}`}
                  />
                  <span className="text-[11px] font-bold text-dashMuted" aria-hidden>←</span>
                  <input
                    value={row.to}
                    onChange={(e) => setRow(row.id, "to", e.target.value)}
                    placeholder="جایگزین (خالی = حذف)"
                    dir="auto"
                    className={inputCls}
                    aria-label={`جایگزین قانون ${row.id}`}
                  />
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    aria-label={`حذف قانون ${row.id}`}
                    className="flex size-8 items-center justify-center rounded-lg border border-dashLine text-rose transition hover:border-rose/40"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* تنظیمات واترمارک */}
          <div className="space-y-3 rounded-xl border border-dashLine bg-dashSurface p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Droplets className="size-4 text-sky" aria-hidden />
                واترمارک متنی / تصویری
              </h3>
              <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold">
                <input
                  type="checkbox"
                  checked={wmEnabled}
                  onChange={(e) => setWmEnabled(e.target.checked)}
                  className="size-4 accent-[#a78bfa]"
                />
                فعال
              </label>
            </div>
            {wmEnabled ? (
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold text-dashMuted">متن واترمارک</span>
                  <input value={wmText} onChange={(e) => setWmText(e.target.value)} className={inputCls} dir="auto" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold text-dashMuted">
                    واترمارک تصویری (نام/نشانی لوگو — نمایشی)
                  </span>
                  <input
                    value={wmImage}
                    onChange={(e) => setWmImage(e.target.value)}
                    placeholder="مثلاً: logo.png"
                    dir="ltr"
                    className={`${inputCls} text-left`}
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold text-dashMuted">موقعیت</span>
                    <select value={wmPosition} onChange={(e) => setWmPosition(e.target.value)} className={inputCls}>
                      {WATERMARK_POSITIONS.map((p) => (
                        <option key={p.key} value={p.key}>{p.fa}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold text-dashMuted">شفافیت ({wmOpacity}٪)</span>
                    <input
                      type="range"
                      min={10}
                      max={90}
                      value={wmOpacity}
                      onChange={(e) => setWmOpacity(Number(e.target.value))}
                      className="mt-2 w-full accent-[#a78bfa]"
                      aria-label="شفافیت واترمارک"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <p className="text-[11px] leading-5 text-dashMuted">
                با فعال‌سازی، متن یا لوگوی شما با موقعیت و شفافیت دلخواه روی همهٔ پیام‌های خروجی نقش می‌بندد.
              </p>
            )}
          </div>
        </div>

        {/* ستون پیش‌نمایش زندهٔ کنار هم */}
        <div className="space-y-4 xl:sticky xl:top-8 xl:self-start">
          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Eye className="size-4 text-lemon" aria-hidden />
              پیش‌نمایش زنده — کنار هم
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-[11px] font-bold text-dashMuted">متن اصلی نمونه</p>
                <div className="rounded-xl bg-dashSurface2 p-3.5">
                  <p className="whitespace-pre-wrap text-[13px] leading-7 text-dashMuted">{text || "—"}</p>
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-bold text-mint">خروجی نهایی تبدیل‌شده</p>
                <div className="rounded-xl border border-mint/20 bg-mint/5 p-3.5">
                  <p className="whitespace-pre-wrap text-[13px] leading-7 text-dashInk" style={wmOpacityStyle as never}>
                    {output || "—"}
                  </p>
                </div>
              </div>
            </div>
            <p className="mt-3 text-[10px] leading-5 text-dashMuted">
              با هر تغییری در تنظیمات، خروجی فوراً به‌روز می‌شود؛ واترمارک با شفافیت {wmEnabled ? wmOpacity : 0}٪
              در موقعیت «{WATERMARK_POSITIONS.find((p) => p.key === wmPosition)?.fa}» اعمال می‌شود.
            </p>
          </div>
          <div className="rounded-xl border border-dashLine bg-dashSurface px-4 py-3 text-[11px] leading-6 text-dashMuted">
            این تنظیمات معادل transform_rules موتور بک‌اند است و پس از انتخاب مسیر انتقال، روی همهٔ
            پیام‌های خروجی همان مسیر اعمال می‌شود.
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   استودیو هوشمند — اسکلت گام بعدی
   ============================================================ */

export function AiStudioView({ wsId }: { wsId: string }) {
  const [secretCount, setSecretCount] = useState<number | null>(null);

  useEffect(() => {
    listSecrets(wsId)
      .then((p) => setSecretCount(p.items.length))
      .catch(() => setSecretCount(null));
  }, [wsId]);

  return (
    <section>
      <h2 className="flex items-center gap-2 text-base font-bold">
        <Sparkles className="size-4 text-rose" aria-hidden />
        استودیو هوشمند
      </h2>
      <p className="mt-1 text-xs leading-5 text-dashMuted">
        بازنویسی، خلاصه‌سازی و تولید محتوای هوشمند برای مسیرهای انتقال.
        <span className="ms-1 rounded-full bg-dashSurface2 px-2 py-0.5 text-[10px] font-bold text-dashMuted">
          اسکلت گام بعدی
        </span>
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Wand2 className="size-4 text-sky" aria-hidden />
            مدل هوش مصنوعی
          </h3>
          <p className="mt-2 text-xs leading-6 text-dashMuted">
            انتخاب بین سرویس‌های هوش مصنوعی (کلید OpenAI یا Gemini) برای بازنویسی و خلاصه‌سازی.
          </p>
          <p className="mt-3 rounded-lg bg-dashSurface2 px-3 py-2 text-[11px] text-dashMuted">
            گاوصندوق امن فضای کاری: {" "}
            {secretCount === null ? "در حال بررسی…" : `${secretCount} اعتبارنامهٔ ذخیره‌شده`}
          </p>
        </div>

        <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <BadgePercent className="size-4 text-lemon" aria-hidden />
            چهار حالت آزادی
          </h3>
          <ul className="mt-2 space-y-1.5 text-xs leading-6 text-dashMuted">
            <li>• کپی دقیق بدون تغییر</li>
            <li>• بازنویسی سبک با حفظ معنا</li>
            <li>• بازنویسی کامل حرفه‌ای</li>
            <li>• تولید محتوای تازه با الهام از مبدأ</li>
          </ul>
        </div>

        <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <ListOrdered className="size-4 text-mint" aria-hidden />
            بودجه و سقف مصرف
          </h3>
          <p className="mt-2 text-xs leading-6 text-dashMuted">
            تعیین سقف روزانه و ماهانهٔ مصرف هوش مصنوعی برای هر فضای کاری، با شفافیت کامل هزینه‌ها.
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-dashed border-dashLineStrong bg-dashSurface px-6 py-8 text-center">
        <p className="text-sm font-semibold">این بخش در گام بعدی تکمیل می‌شود</p>
        <p className="mt-1 text-xs leading-6 text-dashMuted">
          اسکلت و ساختار استودیو آماده است؛ پیاده‌سازی کامل تولید محتوا در تسک بعدی این مایلستون انجام می‌شود.
        </p>
      </div>
    </section>
  );
}

/* ============================================================
   لاگ و وضعیت ارسال — دادهٔ واقعی + رابط کامل در P2-NEXT-004
   ============================================================ */

const DELIVERY_FA: Record<string, string> = {
  PENDING: "در صف",
  SCHEDULED: "زمان‌بندی‌شده",
  READY: "آمادهٔ ارسال",
  RETRY_WAIT: "انتظار تلاش مجدد",
  SENT: "ارسال‌شده",
  DELIVERED: "تحویل‌شده",
  CANCELLED: "لغو‌شده",
  FAILED: "ناموفق",
};

export function LogsView({ wsId }: { wsId: string }) {
  const params = useSearchParams();
  /** P2-NEXT-005: فیلتر خودکار روی یک مقصد (?view=logs&dest=...) از دکمهٔ «مشاهدهٔ گزارش» */
  const destParam = params.get("dest") ?? "";
  const [destFilter, setDestFilter] = useState<string>(destParam);
  const [runs, setRuns] = useState<AutomatedRun[] | null>(null);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    setDestFilter(destParam);
  }, [destParam]);

  useEffect(() => {
    let alive = true;
    automatedRuns(wsId)
      .then((r) => alive && setRuns(r.items))
      .catch((e) => alive && setErr(e instanceof ApiError ? e.message : "خطا در بارگذاری گزارش ارسال"));
    listDestinations(wsId)
      .then((d) => alive && setDestinations(d.items))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [wsId]);

  /** نام نمایشی مقصدِ فیلترشده */
  const filterLabel = useMemo(() => {
    const d = destinations.find((x) => x.id === destFilter);
    return d ? `${d.display_name}` : "";
  }, [destinations, destFilter]);

  /** اجراهای دارای وظیفهٔ تحویل برای مقصدِ فیلترشده */
  const shownRuns = useMemo(() => {
    if (runs === null) return null;
    if (!destFilter) return runs;
    return runs.filter((run) =>
      run.delivery_tasks.some((t) => t.destination_id === destFilter),
    );
  }, [runs, destFilter]);

  return (
    <section>
      <h2 className="flex items-center gap-2 text-base font-bold">
        <ScrollText className="size-4 text-rose" aria-hidden />
        لاگ و وضعیت ارسال
      </h2>
      <p className="mt-1 text-xs leading-5 text-dashMuted">
        آخرین اجراهای خودکار مسیرها و وضعیت تحویل هر پیام.
      </p>

      {/* فیلتر مقصد (P2-NEXT-005) — با ورود از دکمهٔ «مشاهدهٔ گزارش» به‌صورت خودکار تنظیم می‌شود */}
      <div className="mt-3 rounded-xl border border-dashLine bg-dashSurface p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-dashMuted">
            <Filter className="size-3.5" aria-hidden />
            فیلتر روی مقصد
          </span>
          <select
            value={destFilter}
            onChange={(e) => setDestFilter(e.target.value)}
            className={`${inputCls} max-w-[260px] flex-1`}
            aria-label="فیلتر گزارش روی مقصد"
          >
            <option value="">همهٔ مقصدها</option>
            {destinations.map((d) => (
              <option key={d.id} value={d.id}>
                {d.platform === "TELEGRAM"
                  ? "تلگرام"
                  : d.platform === "BALE"
                    ? "بله"
                    : d.platform === "EITAA"
                      ? "ایتا"
                      : d.platform === "RUBIKA_EXPERIMENTAL"
                        ? "روبیکا"
                        : "سروش"}{" "}
                — {d.display_name}
              </option>
            ))}
          </select>
          {destFilter ? (
            <button
              type="button"
              onClick={() => setDestFilter("")}
              className="flex min-h-9 items-center gap-1 rounded-lg border border-dashLine px-3 py-1.5 text-[11px] font-bold text-dashMuted transition hover:border-lavender"
            >
              <X className="size-3.5" aria-hidden />
              حذف فیلتر
            </button>
          ) : null}
        </div>
        {destFilter ? (
          <p className="mt-2 text-[11px] leading-5 text-dashMuted">
            گزارش‌ها فقط روی مقصد «{filterLabel}» محدود شده‌اند؛ فقط اجراهایی نمایش داده می‌شوند که
            وظیفهٔ تحویلی برای این مقصد دارند.
          </p>
        ) : null}
      </div>

      {err ? (
        <div className="mt-3">
          <EmptyState text={err} />
        </div>
      ) : shownRuns === null ? (
        <div className="mt-4">
          <EmptyState text="در حال بارگذاری گزارش…" />
        </div>
      ) : shownRuns.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            text={
              destFilter
                ? "برای این مقصد هنوز اجرایی ثبت نشده است."
                : "هنوز اجرای خودکار ثبت نشده است؛ با فعال‌سازی مسیرهای انتقال، گزارش‌ها اینجا نمایش داده می‌شوند."
            }
          />
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {shownRuns.slice(0, 20).map((run, i) => (
            <li key={i} className="rounded-xl border border-dashLine bg-dashSurface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold">
                  <Send className="size-3.5 text-sky" aria-hidden />
                  اجرای مسیر خودکار
                </p>
                <p className="flex items-center gap-1 text-[11px] text-dashMuted">
                  <Clock className="size-3.5" aria-hidden />
                  {new Date(run.created_at).toLocaleString("fa-IR")}
                </p>
              </div>
              {run.delivery_tasks.length ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {run.delivery_tasks
                    .filter((task) => !destFilter || task.destination_id === destFilter)
                    .map((task) => (
                      <span
                        key={task.id}
                        className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                          task.status === "SENT" || task.status === "DELIVERED"
                            ? "bg-mint/10 text-mint"
                            : task.status === "FAILED"
                              ? "bg-rose/10 text-rose"
                              : "bg-dashSurface2 text-dashMuted"
                        }`}
                      >
                        {DELIVERY_FA[task.status] ?? task.status}
                      </span>
                    ))}
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-dashMuted">بدون وظیفهٔ تحویل</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
