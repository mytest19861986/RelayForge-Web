"use client";

/**
 * نماهای تکمیلی بخش «ارسال پیام‌ها» — P2-NEXT-003.
 *
 * - قالب‌بندی پیام (?view=formatting): اسکلت آمادهٔ گام بعدی + پیش‌نمایش زندهٔ
 *   روش تبدیل (هم‌ارز با transform_rules موتور بک‌اند: قالب، پیشوند/پسوند،
 *   حذف کلمات، حذف منشن اشخاص، درشت‌سازی خط اول).
 * - استودیو هوشمند (?view=ai-studio): اسکلت آمادهٔ گام بعدی.
 * - لاگ و وضعیت ارسال (?view=logs): دادهٔ واقعی گزارش اجرای خودکار مسیرها؛
 *   رابط کامل در تسک P2-NEXT-004 ساخته می‌شود.
 */

import { useEffect, useMemo, useState } from "react";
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
} from "lucide-react";
import { EmptyState } from "@/lib/dash";
import { ApiError, automatedRuns, listSecrets, type AutomatedRun } from "@/lib/api";

const inputCls =
  "w-full rounded-lg border border-dashLine bg-dashBg px-3 py-2.5 text-xs outline-none transition focus:border-dashAccent";

/* ============================================================
   قالب‌بندی پیام — اسکلت + پیش‌نمایش روش تبدیل
   ============================================================ */

const SAMPLE_TEXT = "📢 تخفیف ویژهٔ پایان فصل\nهمهٔ محصولات فروشگاه تا ۴۰٪ تخفیف دارند.\nتا پایان هفته فرصت دارید!";

const TEMPLATES: { key: string; fa: string; pattern: string }[] = [
  { key: "body", fa: "فقط متن اصلی", pattern: "{body}" },
  { key: "title-body", fa: "خط اول درشت + متن", pattern: "{title}\n{body}" },
  { key: "brand-body", fa: "امضای برند + متن", pattern: "{body}\n— {brand}" },
  { key: "source-credit", fa: "متن + ذکر منبع", pattern: "{body}\n({source_credit})" },
];

export function FormattingView() {
  const [text, setText] = useState(SAMPLE_TEXT);
  const [template, setTemplate] = useState("title-body");
  const [prefix, setPrefix] = useState("");
  const [suffix, setSuffix] = useState("");
  const [stripWords, setStripWords] = useState("📢");
  const [stripMentions, setStripMentions] = useState(true);
  const [boldFirstLine, setBoldFirstLine] = useState(true);

  /** پیش‌نمایش سمت کاربر — همان معناشناسی transform_rules بک‌اند */
  const preview = useMemo(() => {
    const strips = stripWords.split(/[،,]/).map((w) => w.trim()).filter(Boolean);
    let body = text;
    for (const word of strips) body = body.split(word).join("");
    if (stripMentions) body = body.replace(/(?<!\w)@\w+/g, "");
    body = body.replace(/\n{3,}/g, "\n\n").trim();
    const lines = body.split("\n");
    const title = lines[0] ?? "";
    const rest = lines.slice(1).join("\n");
    const pattern = TEMPLATES.find((t) => t.key === template)?.pattern ?? "{body}";
    const rendered = pattern
      .replace("{title}", boldFirstLine ? `«${title}»` : title)
      .replace("{body}", rest || body)
      .replace("{brand}", "فروشگاه شما")
      .replace("{source_credit}", "از کانال مبدأ");
    // پیشوند/پسوند با فاصلهٔ مجزا به بدنه می‌چسبند (درشت در متن چپ‌به‌راست و راست‌به‌چپ)
    const glue = (a: string, b: string) => (a && b ? `${a} ${b}` : a || b);
    return glue(glue(prefix.trim(), rendered), suffix.trim()).trim();
  }, [text, template, prefix, suffix, stripWords, stripMentions, boldFirstLine]);

  return (
    <section>
      <h2 className="flex items-center gap-2 text-base font-bold">
        <Type className="size-4 text-dashAccentStrong" aria-hidden />
        قالب‌بندی پیام
      </h2>
      <p className="mt-1 text-xs leading-5 text-dashMuted">
        قالب و تبدیل متن پیام‌ها را پیش از ارسال به مقصدها تعیین کنید.
        <span className="ms-1 rounded-full bg-dashSurface2 px-2 py-0.5 text-[10px] font-bold text-dashMuted">
          اسکلت گام بعدی — ثبت روی مسیرها در تسک بعدی
        </span>
      </p>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        {/* ورودی و تنظیمات */}
        <div className="space-y-4">
          <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Wand2 className="size-4 text-dashInfo" aria-hidden />
              متن نمونه
            </h3>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              className={`${inputCls} mt-3 leading-6`}
              aria-label="متن نمونه برای پیش‌نمایش"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-dashLine bg-dashSurface p-4">
            <h3 className="text-sm font-bold">تنظیمات تبدیل</h3>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">قالب پیام</span>
              <select value={template} onChange={(e) => setTemplate(e.target.value)} className={inputCls}>
                {TEMPLATES.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.fa}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-dashMuted">پیشوند</span>
                <input
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  placeholder="مثلاً: 🔴 فوری"
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-dashMuted">پسوند</span>
                <input
                  value={suffix}
                  onChange={(e) => setSuffix(e.target.value)}
                  placeholder="مثلاً: @yourchannel"
                  className={inputCls}
                />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-dashMuted">حذف کلمات (با «،» جدا کنید)</span>
              <input value={stripWords} onChange={(e) => setStripWords(e.target.value)} className={inputCls} />
            </label>
            <div className="flex flex-wrap gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold">
                <input
                  type="checkbox"
                  checked={stripMentions}
                  onChange={(e) => setStripMentions(e.target.checked)}
                  className="size-4 accent-[#ff6b6b]"
                />
                حذف منشن اشخاص (@)
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold">
                <input
                  type="checkbox"
                  checked={boldFirstLine}
                  onChange={(e) => setBoldFirstLine(e.target.checked)}
                  className="size-4 accent-[#ff6b6b]"
                />
                برجسته‌سازی خط اول
              </label>
            </div>
            <p className="text-[10px] leading-5 text-dashMuted">
              این تنظیمات با ساختار transform_rules موتور بک‌اند (قالب، پیشوند/پسوند، حذف عبارت‌ها، حذف منشن
              اشخاص، درشت‌سازی خط اول) هم‌ارز است و در گام بعدی مستقیماً روی مسیرهای انتقال ذخیره خواهد شد.
            </p>
          </div>
        </div>

        {/* پیش‌نمایش */}
        <div className="rounded-xl border border-dashLine bg-dashSurface p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Eye className="size-4 text-dashOk" aria-hidden />
            پیش‌نمایش روش تبدیل
          </h3>
          <div className="mt-3 rounded-xl bg-dashSurface2 p-4">
            <p className="whitespace-pre-wrap text-sm leading-7">{preview || "—"}</p>
          </div>
          <p className="mt-2 text-[10px] leading-5 text-dashMuted">
            خروجی بالا دقیقاً نشان می‌دهد پیام پس از اعمال قالب‌بندی، با چه شکلی به مقصدها ارسال می‌شود.
          </p>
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
        <Sparkles className="size-4 text-dashAccentStrong" aria-hidden />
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
            <Wand2 className="size-4 text-dashInfo" aria-hidden />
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
            <BadgePercent className="size-4 text-dashWarn" aria-hidden />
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
            <ListOrdered className="size-4 text-dashOk" aria-hidden />
            بودجه و سقف مصرف
          </h3>
          <p className="mt-2 text-xs leading-6 text-dashMuted">
            تعیین سقف روزانه و ماهانهٔ مصرف هوش مصنوعی برای هر فضای کاری، با شفافیت کامل هزینه‌ها.
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-dashed border-dashLine bg-dashSurface px-6 py-8 text-center">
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
  const [runs, setRuns] = useState<AutomatedRun[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    automatedRuns(wsId)
      .then((r) => alive && setRuns(r.items))
      .catch((e) => alive && setErr(e instanceof ApiError ? e.message : "خطا در بارگذاری گزارش ارسال"));
    return () => {
      alive = false;
    };
  }, [wsId]);

  return (
    <section>
      <h2 className="flex items-center gap-2 text-base font-bold">
        <ScrollText className="size-4 text-dashAccentStrong" aria-hidden />
        لاگ و وضعیت ارسال
      </h2>
      <p className="mt-1 text-xs leading-5 text-dashMuted">
        آخرین اجراهای خودکار مسیرها و وضعیت تحویل هر پیام.
        <span className="ms-1 rounded-full bg-dashSurface2 px-2 py-0.5 text-[10px] font-bold text-dashMuted">
          رابط کامل در تسک P2-NEXT-004
        </span>
      </p>

      {err ? (
        <div className="mt-3">
          <EmptyState text={err} />
        </div>
      ) : runs === null ? (
        <div className="mt-4">
          <EmptyState text="در حال بارگذاری گزارش…" />
        </div>
      ) : runs.length === 0 ? (
        <div className="mt-4">
          <EmptyState text="هنوز اجرای خودکار ثبت نشده است؛ با فعال‌سازی مسیرهای انتقال، گزارش‌ها اینجا نمایش داده می‌شوند." />
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {runs.slice(0, 20).map((run, i) => (
            <li key={i} className="rounded-xl border border-dashLine bg-dashSurface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold">
                  <Send className="size-3.5 text-dashInfo" aria-hidden />
                  اجرای مسیر خودکار
                </p>
                <p className="flex items-center gap-1 text-[11px] text-dashMuted">
                  <Clock className="size-3.5" aria-hidden />
                  {new Date(run.created_at).toLocaleString("fa-IR")}
                </p>
              </div>
              {run.delivery_tasks.length ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {run.delivery_tasks.map((task) => (
                    <span
                      key={task.id}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                        task.status === "SENT" || task.status === "DELIVERED"
                          ? "bg-dashOk/10 text-dashOk"
                          : task.status === "FAILED"
                            ? "bg-dashAccent/10 text-dashAccentStrong"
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
