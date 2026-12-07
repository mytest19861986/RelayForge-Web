"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Send,
  Radio,
  Filter,
  LayoutDashboard,
  LifeBuoy,
  MessageSquare,
  type LucideIcon,
} from "lucide-react";

const MESSENGERS = ["ایتا", "بله", "تلگرام", "روبیکا"];

interface Feature {
  icon: LucideIcon;
  title: string;
  text: string;
}

const FEATURES: Feature[] = [
  {
    icon: MessageSquare,
    title: "انتقال خودکار بین پیام‌رسان‌ها",
    text: `پیام‌های ${MESSENGERS.join("، ")} را به‌شکل زنده دنبال کنید و همان محتوا را، با قالب و امضای دلخواه، خودکار در کانال‌ها و گروه‌های مقصد منتشر کنید.`,
  },
  {
    icon: Radio,
    title: "انتقال زنده و آرشیو کانال با بازهٔ زمانی",
    text: "به‌جای انتقال لحظه‌ای، یک بازهٔ زمانی مشخص از آرشیو کانال مبدأ را انتخاب کنید؛ رله‌فورج همان بازه را با ترتیب و صحت کامل منتقل می‌کند.",
  },
  {
    icon: Filter,
    title: "تفکیک و فیلتر هوشمند محتوا",
    text: "قوانین خودتان را تعریف کنید: از هر مبدأ فقط دستهٔ محتوای دلخواه — متن، عکس، ویدیو یا فایل — عبور کند و بقیه نادیده گرفته شود.",
  },
  {
    icon: LayoutDashboard,
    title: "پنل مدیریت و پشتیبانی",
    text: "وضعیت همهٔ مسیرها، صف تحویل و خطاها در یک داشبورد فارسی قابل مشاهده است؛ در صورت نیاز، تیکت پشتیبانی ثبت کنید و پاسخ بگیرید.",
  },
];

const PLANS = [
  {
    name: "پلن آزاد",
    price: "۰",
    unit: "تومان در ماه",
    perks: ["۱ مسیر فعال", "انتقال آرشیو روزانه", "پنل مدیریت فارسی"],
  },
  {
    name: "پلن حرفه‌ای",
    price: "۲۹۰٬۰۰۰",
    unit: "تومان در ماه",
    perks: [
      "۱۰ مسیر فعال",
      "انتقال زنده + آرشیو با بازهٔ زمانی",
      "فیلتر هوشمند پیشرفته",
      "پشتیبانی تیکت با اولویت",
    ],
    featured: true,
  },
  {
    name: "پلن اختصاصی",
    price: "توافقی",
    unit: "طبق نیاز",
    perks: ["مسیرهای نامحدود", "بودجه و گزارش اختصاصی", "پشتیبانی اختصاصی"],
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      {/* ---------- Header ---------- */}
      <header className="sticky top-0 z-10 border-b border-hairline bg-paper/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5" aria-label="رله‌فورج — صفحهٔ اصلی">
            <span
              aria-hidden
              className="flex size-9 items-center justify-center rounded-lg bg-turquoise text-lg font-bold text-white"
            >
              R
            </span>
            <span className="leading-tight">
              <strong className="block text-[15px]">رله‌فورج</strong>
              <small className="block text-[11px] text-muted">RelayForge</small>
            </span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-muted md:flex" aria-label="ناوبری اصلی">
            <a className="link-quiet" href="#features">ویژگی‌ها</a>
            <a className="link-quiet" href="#plans">پلن‌ها</a>
            <a className="link-quiet" href="#faq">پرسش‌های پرتکرار</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href="/auth"
              className="rounded-lg border border-turquoise/30 bg-turquoise-soft px-3.5 py-2 text-sm font-medium text-turquoise-dark transition hover:border-turquoise/60"
            >
              ورود
            </Link>
            <Link
              href="/auth?mode=register"
              className="rounded-lg bg-turquoise px-3.5 py-2 text-sm font-medium text-white shadow-soft transition hover:bg-turquoise-dark"
            >
              ثبت‌نام
            </Link>
          </div>
        </div>
      </header>

      {/* ---------- Hero ---------- */}
      <main className="flex-1">
        <section className="border-b border-hairline bg-gradient-to-b from-white to-paper">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.15fr_.85fr] lg:py-20">
            <div className="hero-rule" style={{ containerType: "inline-size" }}>
              <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-turquoise/25 bg-turquoise-soft px-3 py-1 text-xs font-medium text-turquoise-dark">
                <Send aria-hidden className="size-3.5" />
                سامانهٔ فارسی انتقال محتوای پیام‌رسان‌ها
              </p>
              <h1 className="text-3xl font-bold leading-[1.35] sm:text-4xl lg:text-[2.6rem]">
                رله‌فورج؛ محتوای کانال‌های شما،
                <span className="text-turquoise"> خودکار در همهٔ پیام‌رسان‌ها</span>
              </h1>
              <p className="mt-5 max-w-xl text-[15px] leading-8 text-muted">
                کانال‌های ایتا، بله، تلگرام و روبیکا را به هم وصل کنید: پیام‌های زنده و آرشیو
                کانال را دریافت کنید، با فیلتر هوشمند فقط محتوای دلخواه را انتخاب کنید و خودکار
                در مقصدهای خود منتشر کنید — همه‌چیز از یک پنل فارسی و ساده.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/auth?mode=register"
                  className="inline-flex items-center gap-2 rounded-xl bg-turquoise px-5 py-3 text-sm font-medium text-white shadow-lifted transition hover:bg-turquoise-dark"
                >
                  ساخت حساب کاربری
                  <ArrowLeft aria-hidden className="size-4" />
                </Link>
                <a href="#features" className="text-sm font-medium text-turquoise-dark underline underline-offset-8">
                  مشاهدهٔ امکانات
                </a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-2 text-xs text-muted" aria-label="پیام‌رسان‌های پشتیبانی‌شده">
                {MESSENGERS.map((m) => (
                  <li key={m} className="rounded-full border border-hairline bg-white px-3 py-1">
                    {m}
                  </li>
                ))}
              </ul>
            </div>

            {/* mini panel mock — نشریه‌ای و ساکت، بدون گرادیان */}
            <div className="rounded-tile border border-hairline bg-white shadow-lifted">
              <div className="flex items-center justify-between border-b border-hairline px-5 py-3.5">
                <span className="text-sm font-bold">پنل کاربری رله‌فورج</span>
                <span className="flex items-center gap-1.5 text-xs text-turquoise-dark">
                  <span aria-hidden className="size-2 rounded-full bg-turquoise" />
                  موتور فعال
                </span>
              </div>
              <div className="grid gap-3 p-5 sm:grid-cols-3">
                {[
                  { k: "پیام امروز", v: "۱٬۲۴۰" },
                  { k: "در صف تحویل", v: "۸۶" },
                  { k: "مسیر فعال", v: "۷" },
                ].map((s) => (
                  <div key={s.k} className="rounded-card border border-hairline bg-paper px-3 py-3 text-center">
                    <div className="text-lg font-bold text-turquoise-dark">{s.v}</div>
                    <div className="mt-1 text-[11px] text-muted">{s.k}</div>
                  </div>
                ))}
              </div>
              <div className="border-t border-hairline px-5 py-4">
                <p className="text-xs leading-6 text-muted">
                  «کانال تلگرام ← فیلتر فقط ویدیو ← کانال ایتا» — نمونهٔ مسیر فعال.
                  هر مسیر جداگانه قابل توقف، بازبینی و زمان‌بندی است.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Features ---------- */}
        <section id="features" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-18">
          <h2 className="text-2xl font-bold">چهار ستون رله‌فورج</h2>
          <p className="mt-2 max-w-xl text-sm leading-7 text-muted">
            همهٔ آنچه برای جریان خودکار محتوا لازم است، در قالبی فارسی و قابل فهم.
          </p>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <article
                key={f.title}
                className="group rounded-card border border-hairline bg-white p-5 shadow-soft transition hover:border-turquoise/40 hover:shadow-lifted"
              >
                <span
                  aria-hidden
                  className="mb-4 flex size-10 items-center justify-center rounded-lg bg-turquoise-soft text-turquoise-dark"
                >
                  <f.icon className="size-5" />
                </span>
                <h3 className="text-[15px] font-bold leading-7">{f.title}</h3>
                <p className="mt-2 text-[13px] leading-7 text-muted">{f.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ---------- Plans ---------- */}
        <section id="plans" className="border-y border-hairline bg-white/60">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-2xl font-bold">پلن‌های رله‌فورج</h2>
            <p className="mt-2 text-sm leading-7 text-muted">
              همیشه با پلن آزاد شروع کنید؛ هر زمان خواستید ارتقا دهید.
            </p>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {PLANS.map((p) => (
                <article
                  key={p.name}
                  className={`rounded-tile border p-6 ${
                    p.featured
                      ? "border-turquoise/50 bg-white shadow-lifted"
                      : "border-hairline bg-white shadow-soft"
                  }`}
                >
                  {p.featured && (
                    <span className="mb-3 inline-block rounded-full bg-turquoise px-2.5 py-0.5 text-[11px] font-medium text-white">
                      پیشنهاد ما
                    </span>
                  )}
                  <h3 className="text-[15px] font-bold">{p.name}</h3>
                  <p className="mt-3">
                    <strong className={`text-xl ${p.featured ? "text-turquoise-dark" : ""}`}>
                      {p.price}
                    </strong>{" "}
                    <span className="text-xs text-muted">{p.unit}</span>
                  </p>
                  <ul className="mt-5 space-y-2.5 text-[13px] leading-6 text-muted">
                    {p.perks.map((perk) => (
                      <li key={perk} className="flex items-start gap-2">
                        <Check aria-hidden className="mt-1 size-3.5 shrink-0 text-turquoise" />
                        {perk}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/auth?mode=register"
                    className={`mt-6 block rounded-lg px-4 py-2.5 text-center text-sm font-medium transition ${
                      p.featured
                        ? "bg-turquoise text-white hover:bg-turquoise-dark"
                        : "border border-turquoise/30 bg-turquoise-soft text-turquoise-dark hover:border-turquoise/60"
                    }`}
                  >
                    شروع کنید
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- FAQ ---------- */}
        <section id="faq" className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-bold">پرسش‌های پرتکرار</h2>
          <div className="mt-6 divide-y divide-hairline rounded-card border border-hairline bg-white">
            {[
              {
                q: "برای شروع به چه چیزی نیاز دارم؟",
                a: "فقط یک حساب کاربری رله‌فورج و اتصال کانال‌هایتان؛ بقیهٔ کارها خودکار انجام می‌شود.",
              },
              {
                q: "پشتیبانی چگونه است؟",
                a: "از داخل پنل، در بخش پشتیبانی تیکت ثبت کنید؛ پاسخ در همان‌جا پیگیری می‌شود.",
              },
              {
                q: "اگر مسیری خطا دهد چه می‌شود؟",
                a: "صف تحویل با ثبت وضعیت UNCERTAIN و ابزار آشتی، اجازهٔ بازبینی و تلاش دوبارهٔ امن می‌دهد.",
              },
            ].map((item) => (
              <details key={item.q} className="group px-5 py-4">
                <summary className="cursor-pointer list-none text-sm font-bold marker:hidden">
                  {item.q}
                </summary>
                <p className="mt-2.5 text-[13px] leading-7 text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="border-t border-hairline bg-white/70">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2 text-sm text-muted">
            <LifeBuoy aria-hidden className="size-4 text-turquoise" />
            <span>رله‌فورج — انتقال خودکار محتوای پیام‌رسان‌های فارسی</span>
          </div>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-muted" aria-label="ناوبری پابرگ">
            <a className="link-quiet" href="#features">ویژگی‌ها</a>
            <a className="link-quiet" href="#plans">پلن‌ها</a>
            <Link className="link-quiet" href="/auth">ورود / ثبت‌نام</Link>
          </nav>
        </div>
        <p className="border-t border-hairline py-3 text-center text-[11px] text-muted">
          © ۱۴۰۵ رله‌فورج — ساخته‌شده با احترام به حریم خصوصی حساب‌های کاربری.
        </p>
      </footer>
    </div>
  );
}
