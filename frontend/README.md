# رله‌فورج — فرانت‌اند Next.js (P2-NEXT-001)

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
- `src/lib/api.ts` — کلاینت API امن (فقط کوکی HttpOnly)
- `public/fonts/` — فونت محلی Vazirmatn (OFL)؛ صفر CDN خارجی

## قراردادها

- نشست فقط با کوکی HttpOnly برقرار می‌ماند؛ هیچ دادهٔ نشست در مرورگر نوشته نمی‌شود.
- احراز هویت فقط با کوکی HttpOnly (`credentials: "include"`).
- واژگان رابط «کاربر / حساب کاربری»؛ بدون واژهٔ «شرکت/مستأجر».
