# رله‌فورج — فرانت‌اند Next.js (P2-NEXT-001 + P2-NEXT-002)

فرانت‌اند مدرن وب‌سایت رله‌فورج: **Next.js (App Router) + TypeScript + Tailwind CSS**.

## اجرای محلی

```bash
cd frontend
npm install
npm run dev        # http://localhost:3000
```

بک‌اند Django روی `127.0.0.1:8020` بالا باشد (مثلاً با
`deploy/docker-compose.staging.yml` از همان مخزن). تمام درخواست‌های
`/api/v1/*` از طریق rewrite در `next.config.ts` به همان مبدأ پروکسی
می‌شوند تا کوکی نشست HttpOnly بدون هیچ CORS کار کند. برای تغییر مبدأ:

```bash
RF_BACKEND_ORIGIN=http://127.0.0.1:8020 npm run dev
```

## ساختار

- `src/app/page.tsx` — صفحهٔ اصلی معرفی (Hero، ۴ کارت ویژگی، پلن‌ها، FAQ، فوتر)
- `src/app/auth/page.tsx` — ورود/ثبت‌نام کاربر عادی (متصل به `/api/v1/auth/*`)
- `src/app/dashboard/page.tsx` — داشبورد کاربر: KPI + «مبدا و انتقال» با ۴ تب پیام‌رسان (ایتا/بله/تلگرام/روبیکا) + اعلان‌ها
- `src/app/tickets/page.tsx` — تیکت‌های پشتیبانی کاربر (ثبت/مشاهده/پاسخ)
- `src/app/orders/page.tsx` — سفارش‌های فروشگاه کاربر
- `src/app/admin/login/page.tsx` + `src/app/admin/page.tsx` — پنل سوپرادمین/اپراتور (ورود با توکن، مدیریت کاربران، ۴ مجوز مستقل، تیکت‌ها، دفتر ممیزی)
- `src/lib/api.ts` — کلاینت API امن (فقط کوکی HttpOnly)
- `src/lib/dash.tsx` — پوستهٔ مشترک داشبورد (سایدبار تیره، نوار پایین موبایل، کارت KPI، جدول)
- `public/fonts/` — فونت محلی Vazirmatn (OFL)؛ صفر CDN خارجی
- `public/manifest.webmanifest` + `public/icons/` — PWA (نصب روی اندروید/iOS؛ standalone، rtl، fa)

## PWA

- `manifest.webmanifest` با `display: standalone`، `dir: rtl`، `lang: fa` و رنگ‌های هماهنگ با داشبورد.
- متاتگ‌های iOS/اندروید در `layout.tsx` (viewport-fit=cover، apple-mobile-web-app-capable، themeColor).
- طراحی موبایل-فرست با منوی کشویی، نوار پایین ۵ تبه، دکمه‌های لمسی ≥ 44px و `env(safe-area-inset-*)`.

## قراردادها

- نشست فقط با کوکی HttpOnly برقرار می‌ماند؛ هیچ دادهٔ نشست در مرورگر نوشته نمی‌شود.
- احراز هویت فقط با کوکی HttpOnly (`credentials: "include"`).
- واژگان رابط «کاربر / حساب کاربری»؛ بدون واژهٔ «شرکت/مستأجر».
