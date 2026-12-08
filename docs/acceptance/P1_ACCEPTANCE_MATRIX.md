# P1_ACCEPTANCE_MATRIX — RelayForge-Web

- تسک: T-001 | نسخه: v1 | طرح: p1 | مایل‌استون: P1-M0 | تاریخ: 2026-12-06 (UTC)
- هدف: ممیزی و تثبیت Baseline — بدون تغییر کد محصول
- تنها فایل مجاز تغییر این تسک: `docs/acceptance/P1_ACCEPTANCE_MATRIX.md`
- روش راستی‌آزمایی: GitHub API مستقیم + کلون read-only در SHA ممیزی + اجرای `ruff check .` با پیکربندی خود مخزن (ruff 0.17.6؛ محدوده >=0.8,<1.0 پین نشده)

## الف) AC-001.1 — هویت منبع (VERIFIED)

| مورد | مقدار | وضعیت |
|---|---|---|
| مخزن | https://github.com/mytest19861986/RelayForge-Web | VERIFIED |
| شاخهٔ پایه | `feat/m9-multitenant-full-service` (head = 3ca6e35) | VERIFIED |
| SHA پایه | `3ca6e35feedfab4b222cd9a2d34cc2d6829e001e` | VERIFIED (کامیت 2026-12-06T11:40:03Z) |
| Draft PR | #12 — open/draft، head=feat/m9-multitenant-full-service@3ca6e35، base=main (+2267/−48، 35 فایل، 10 کامیت) | VERIFIED |

## ب) AC-001.2 — خط پایهٔ آزمون محلی (REPORTED)

- نتیجهٔ گزارش‌شده: 150 passed، 0 failed، 1 skipped — منبع: زمینهٔ T-001 (اجرای محلی)؛ بازاجرا در محیط ممیزی انجام نشد (نبود PostgreSQL 16/RLS محلی) → REPORTED
- ۲ فایل مستثنا (نبود ffmpeg در ایمیج آزمون محلی):
  1. `tests/integration/test_m5_media_worker_podcast_and_auto_routes.py`
  2. `tests/integration/test_m7_50_tenant_mixed_load_oc07.py`
- وجود هر دو فایل در repo@3ca6e35 (tests/integration): VERIFIED
- مغایرت مشاهده‌شده: متن PR#12 می‌گوید «Baseline: 116 passed, 0 failed, 0 skipped» — ناسازگار با زمینهٔ T-001 (150/0/1)؛ احتمالاً قدیمی؛ اصلاح توضیح PR به عهدهٔ مدیر.

## ج) AC-001.3 — نتیجهٔ واقعی CI (Run #75)

- ورک‌فلو: `.github/workflows/ci-m0.yml` (نام: «M0 through M8 gates») → VERIFIED (وجود فایل و قدم `ruff check .`)
- Run #75 (run_id=47645037041، event=pull_request، head_sha=3ca6e35feed…، 2026-12-06T11:40:11Z): conclusion=FAILURE → VERIFIED (GitHub Actions API)
- نخستین قدم شکست‌خورده: `Run ruff check .`؛ قدم‌های بعدی (lint-imports، gates، docker smoke، `pytest -v tests/unit tests/integration -s`، upload-artifact): skipped → VERIFIED (jobs API)
- خطاهای Ruff — مجموع 94: 86×E501، 3×I001، 2×F401، 2×F841، 1×E402 → VERIFIED با اجرای مستقل `ruff check . --statistics` روی کلون همان SHA (تطابق کامل: 86/3/2/2/1 = 94)
- متن خام لاگ Run #75 از Logs API خوانده نشد؛ شاهد جانشین: jobs API + اجرای مستقل ruff در همان SHA.

### ج-۱) فهرست موارد تأییدنشده
1. شمار آزمون‌های محلی (150/0/1): فقط REPORTED؛ بازاجرا نشد.
2. عدد PR#12 (116/0/0): ناسازگار با زمینه؛ نیازمند تصمیم مدیر برای تعیین مرجع.
3. متن دقیق لاگ CI Run #75: خوانده نشد (دسترسی لاگ).
4. pytest در CI: هرگز اجرا نشد (پس از شکست Ruff، skipped)؛ هیچ Evidence آزمونی از سمت CI وجود ندارد.
5. وضعیت واقعی DB/RLS روی Runtime: فقط ممیزی ایستای سورس.
6. «Real sends: 0»: فقط ادعای متن PR#12؛ شاهد مستقل ندارد.
7. عدد «59 جدول FORCE RLS تا 0012_m9_shop_orders»: در سطح سورس VERIFIED (51 جدول `database_schema.sql` بخش 13 + 2 جدول مایگریشن 0010 + 2 جدول 0011 + 4 جدول 0012 = 59)؛ وضعیت DB اجرایی طبق بند 5 UNKNOWN.

## د) AC-001.4 — پایبندی محدودهٔ p1

- تنها تغییر: ایجاد همین فایل روی شاخهٔ `task/T-001` (یک کامیت؛ بدون تغییر کد محصول).
- بدون push به شاخهٔ پایه، بدون merge/PR، بدون Deploy، بدون Secret، بدون ارسال واقعی.
- خارج از محدوده: BOT / InboxYar / RelayForge 4.3.24.

## هـ) مراجع Evidence

- GitHub API: commits/3ca6e35…، pulls/12، actions runs #75 + jobs (run_id 47645037041)
- کلون read-only در 3ca6e35 + `ruff check . --statistics` → 86 E501 / 3 I001 / 2 F401 / 2 F841 / 1 E402 — Found 94 errors
- تهیه‌کننده: Coder (T-001) — 2026-12-06
