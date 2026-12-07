# راهنمای راه‌اندازی محیط Staging — RelayForge-Web (T-023)

راه‌اندازی گام‌به‌گام بستهٔ Staging: `deploy/docker-compose.staging.yml`
به‌همراه `deploy/staging.env` (کپیِ پرشدهٔ `deploy/staging.env.example`).

**دامنه:** فقط محیط Staging روی سرور آزمایشی — هرگز Production (که
`docker-compose.prod.yml` و رویهٔ `deploy/pitr` معتبر است). بدون هیچ توکن
واقعی پیام‌رسان/AI/پرداخت؛ Staging هیچ ارسال واقعی انجام نمی‌دهد.

## ۱) پیش‌نیازها

- Docker Engine نسخهٔ ۲۴+ با افزونهٔ Compose v2 (بررسی: `docker compose version`).
- حداقل ۲ گیگابایت RAM و ۵ گیگابایت دیسک آزاد.
- سورس‌کد روی سرور: `git clone` و checkout روی کامیت مورد نظر Staging
  (مثلاً `feat/m9-multitenant-full-service`).
- پورت `8020` روی loopback آزاد باشد — تنها پورت منتشرشدهٔ این بسته.
- ابزارهای `curl` و `openssl` نصب باشند؛ بدون هیچ Secret واقعی از Production.

## ۲) اجزای بسته

| سرویس | شرح |
| --- | --- |
| `postgres` | PostgreSQL 16 (`postgres:16-alpine`) با healthcheck و volume اختصاصی `relayforge_staging_pgdata`؛ بدون پورت منتشرشده. |
| `web` | ایمیج `deploy/Dockerfile.app` با کاربر غیرروت `10000:10000`؛ فقط `127.0.0.1:8020:8000`. |
| `worker` | همان ایمیج با `relayforge.workers.dispatcher --worker-id staging-worker-1`. |
| `migrate` | همان ایمیج با `relayforge.adapters.db_migrator`؛ فقط با پروفایل `migrate` (بخش ۵). |

## ۳) ساخت کلیدها و فایل staging.env

دستورها از دایرکتوری `deploy/`:

```bash
cp staging.env.example staging.env
chmod 600 staging.env

# تولید مقدارها (خروجی هر دستور را در staging.env جایگزین کنید):
openssl rand -hex 32      # DJANGO_SECRET_KEY
openssl rand -base64 32   # RF_MASTER_KEK_B64 (دقیقاً ۳۲ بایت)
openssl rand -hex 24      # رمز سوپریوزر PG و رمز هر سه نقش (برای هر مقدار جدا بزنید)
openssl rand -hex 32      # RF_OPERATOR_BEARER_TOKEN
```

- رمز هر نقش باید دقیقاً همان رمزِ داخل `DATABASE_*_URL` باشد (خروجی هگز
  در کوتیشن‌گذاری مشکلی ندارد).
- **`staging.env` را هرگز commit نکنید** — `.gitignore` فعلی آن را پوشش نمی‌دهد.

## ۴) راه‌اندازی گام‌به‌گام

### ۴.۱ — راه‌اندازی PostgreSQL

```bash
docker compose -f docker-compose.staging.yml up -d postgres
docker compose -f docker-compose.staging.yml ps postgres   # صبر تا STATUS = healthy
```

### ۴.۲ — اجرای مایگریشن‌ها

طبق بخش ۵ پیش بروید (نقش‌های اپلیکیشن در همین مرحله ساخته می‌شوند).

### ۴.۳ — تعیین رمز نقش‌های دیتابیس

مایگریشن نقش‌ها را **بدون رمز** می‌سازد؛ با همان رمزهای `staging.env`
رمزگذاری‌شان کنید:

```bash
docker compose -f docker-compose.staging.yml exec -T postgres psql -U postgres -d relayforge \
  -v ON_ERROR_STOP=1 \
  -c "ALTER ROLE relayforge_web      WITH PASSWORD '<رمز-WEB-از-staging.env>'" \
  -c "ALTER ROLE relayforge_operator WITH PASSWORD '<رمز-OPERATOR-از-staging.env>'" \
  -c "ALTER ROLE relayforge_worker   WITH PASSWORD '<رمز-WORKER-از-staging.env>'"
```

### ۴.۴ — اجرای web و worker

```bash
docker compose -f docker-compose.staging.yml up -d
docker compose -f docker-compose.staging.yml ps   # هر سه سرویس running و web بعد از لحظاتی healthy
```

## ۵) اجرای مایگریشن‌ها

```bash
docker compose -f docker-compose.staging.yml --profile migrate run --rm migrate
```

- خروجی مورد انتظار: `APPLIED` (بار اول) یا `ALREADY_APPLIED` (اجرای مجدد
  امن و idempotent است).
- خطای `MigrationChecksumMismatchError` یعنی فایل یک مایگریشنِ اعمال‌شده
  با سورس نسخهٔ فعلی تفاوت دارد؛ با سورس همان نسخه اجرا کنید.
- تأیید ledger (انتظار: `12`):

```bash
docker compose -f docker-compose.staging.yml exec -T postgres psql -U postgres -d relayforge \
  -tAc "SELECT count(*) FROM app.schema_migrations;"
```

## ۶) بررسی سلامت (healthcheck)

```bash
curl -fsS http://127.0.0.1:8020/api/v1/health ; echo
```

پاسخ `200` یعنی اتصال web به دیتابیس برقرار و هر ۱۲ مایگریشن ثبت شده‌اند
(وگرنه `503`). بررسی اضافه — API اپراتور با توکن Bearer (بدون کوکی/TLS):

```bash
TOKEN=$(grep -E '^RF_OPERATOR_BEARER_TOKEN=' staging.env | cut -d= -f2-)
curl -fsS -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8020/api/v1/operator/tenants ; echo
```

## ۷) بررسی ۵۹ جدول FORCE RLS

```bash
docker compose -f docker-compose.staging.yml exec -T postgres psql -U postgres -d relayforge -tAc \
  "SELECT count(*) FROM pg_catalog.pg_class c
   JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'app' AND c.relkind = 'r'
     AND c.relrowsecurity AND c.relforcerowsecurity;"
```

- خروجی مورد انتظار: **59** (۵۱ جدول طرح‌وارهٔ پایه + ۸ جدول مایگریشن‌های M9).
- بررسی مکمل — هیچ نقشی حق دورزدن RLS نداشته باشد (انتظار: `0`):

```bash
docker compose -f docker-compose.staging.yml exec -T postgres psql -U postgres -d relayforge -tAc \
  "SELECT count(*) FROM pg_catalog.pg_roles
   WHERE rolname LIKE 'relayforge_%' AND rolbypassrls;"
```

## ۸) مشاهدهٔ لاگ‌ها

```bash
docker compose -f docker-compose.staging.yml logs -f web        # پیوستن به لاگ web
docker compose -f docker-compose.staging.yml logs -f worker     # پیوستن به لاگ worker
docker compose -f docker-compose.staging.yml logs --tail=200 postgres
docker compose -f docker-compose.staging.yml ps                 # وضعیت و healthcheck
```

لاگ‌ها JSON ساختاریافته‌اند، Secretها با فیلتر scrub حذف می‌شوند و هر
درخواست با `X-Correlation-ID` قابل ردیابی است.

**نکتهٔ کوکی/TLS:** ورود مرورگر روی HTTP ساده ممکن نیست — کوکی
`__Host-rf_session` فقط روی HTTPS ست می‌شود و مسیر جایگزین
(`RF_ALLOW_INSECURE_LOCAL_COOKIE`) تنها با `REMOTE_ADDR` واقعی `127.0.0.1`
فعال می‌شود که از مسیر پورت Docker (NAT بریج) برقرار نیست. برای تست ورود،
پروکسی معکوس TLS (مثلاً Caddy) جلوی `127.0.0.1:8020` بگذارید و
`RF_TRUST_PROXY_SSL_HEADER=true` و Host مربوطه را در `RF_ALLOWED_HOSTS`
تنظیم کنید. healthcheck و API اپراتور روی HTTP ساده کار می‌کنند.

## ۹) توقف، آغاز مجدد و حذف کامل

```bash
docker compose -f docker-compose.staging.yml stop      # توقف موقت (داده‌ها می‌مانند)
docker compose -f docker-compose.staging.yml start     # آغاز مجدد
docker compose -f docker-compose.staging.yml down      # حذف کانتینرها؛ volume می‌ماند
docker compose -f docker-compose.staging.yml down -v   # حذف کامل داده‌ها — بازگشت‌ناپذیر!
```

پیش از هر ارتقا حتماً طبق `STAGING_ROLLBACK.md` بکاپ بگیرید.
