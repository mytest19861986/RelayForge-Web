# راهنمای بازگشت (Rollback) و بازیابی Staging — RelayForge-Web (T-023)

**دامنه:** فقط محیط Staging (`deploy/docker-compose.staging.yml`). Production
از رویهٔ اختصاصی PITR/pgBackRest خود (`deploy/pitr`) پیروی می‌کند و هرگز
نباید با دستورهای این سند تغییر کند یا به آن دست زده شود.

## ۱) اصول

- پیش از هر ارتقا (کد یا اسکیما)، گرفتن بکاپ طبق بخش ۲ **الزامی** است.
- مایگریشن‌ها forward-only هستند (ledger با checksum؛ مایگریشن معکوس
  نداریم): اگر ارتقای جدید مایگریشن داشته باشد، بازگشتِ فقط کد کافی نیست
  و دیتابیس هم باید به بکاپِ پیش از ارتقا بازگردد (بخش ۴).
- بازگشت کامل = کد/ایمیجِ نسخهٔ سالم (بخش ۳) + در صورت تغییر اسکیما،
  restore دیتابیس (بخش ۴).

## ۲) بکاپ pg_dump پیش از ارتقا

دستورها از دایرکتوری `deploy/`:

```bash
mkdir -p ../backups
TS=$(date +%Y%m%d-%H%M%S)
docker compose -f docker-compose.staging.yml exec -T postgres \
  pg_dump -U postgres -d relayforge -Fc > "../backups/relayforge-staging-$TS.dump"
sha256sum "../backups/relayforge-staging-$TS.dump" > "../backups/relayforge-staging-$TS.dump.sha256"
```

تأیید سلامت آرشیو (لیست اشیای dump باید بدون خطا چاپ شود):

```bash
docker compose -f docker-compose.staging.yml exec -T postgres pg_restore --list \
  < "../backups/relayforge-staging-$TS.dump" | head -15
```

- `-T` برای جلوگیری از خرابی باینری در انتقال الزامی است؛ قالب `-Fc`
  امکان `pg_restore --list` و restore انتخابی می‌دهد.
- دست‌کم دو بکاپ اخیر را نگه دارید و sha256 را در گزارش ارتقا ثبت کنید.

## ۳) بازگشت نسخهٔ کد/ایمیج

```bash
cd <مسیر-سورس-روی-سرور>
git log --oneline -8        # یافتن SHA نسخهٔ سالم قبلی
git checkout <SHA-نسخهٔ-سالم>
cd deploy
docker compose -f docker-compose.staging.yml build
docker compose -f docker-compose.staging.yml up -d
```

- اگر ارتقای خراب **مایگریشن جدیدی اعمال نکرده بود**، همین کافی است؛ وگرنه بخش ۴.
- راه جایگزین: pin کردن ایمیج با tag/digest از رجیستری و `up -d` بدون rebuild.

## ۴) بازگشت کامل دیتابیس (فقط Staging)

نقش‌ها و رمزهایشان در سطح cluster ذخیره می‌شوند و با حذف/ساخت دیتابیس از
بین نمی‌روند؛ فقط محتوای دیتابیس `relayforge` بازگردانی می‌شود:

```bash
docker compose -f docker-compose.staging.yml stop web worker
docker compose -f docker-compose.staging.yml exec -T postgres dropdb   -U postgres relayforge
docker compose -f docker-compose.staging.yml exec -T postgres createdb -U postgres relayforge
docker compose -f docker-compose.staging.yml exec -T postgres pg_restore -U postgres -d relayforge \
  < "../backups/relayforge-staging-<TIMESTAMP>.dump"
docker compose -f docker-compose.staging.yml up -d
```

پس از restore، بررسی‌های بخش‌های ۶ و ۷ `STAGING_RUNBOOK.md` (سلامت و ۵۹
جدول FORCE RLS) را دوباره اجرا و نتیجه را ثبت کنید.

## ۵) تمرین بازیابی (Restore Drill) روی دیتابیس ایزوله

هدف: اثبات قابلیت بازیابی بکاپ، **بدون دست‌زدن به دیتابیس اصلی Staging و
بدون هیچ تماسی با Production**. توصیه: هر فصل یک‌بار اجرا شود.

```bash
DRILL="relayforge_drill_$(date +%Y%m%d_%H%M%S)"
docker compose -f docker-compose.staging.yml exec -T postgres createdb -U postgres "$DRILL"
docker compose -f docker-compose.staging.yml exec -T postgres pg_restore -U postgres -d "$DRILL" \
  < "../backups/relayforge-staging-<TIMESTAMP>.dump"
```

سه تأیید (خروجی مورد انتظار کنار هر دستور):

```bash
# ۵.۱ — شمار جدول‌های FORCE RLS (انتظار: 59)
docker compose -f docker-compose.staging.yml exec -T postgres psql -U postgres -d "$DRILL" -tAc \
  "SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='app' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity;"

# ۵.۲ — سجل مایگریشن‌ها (انتظار: 12)
docker compose -f docker-compose.staging.yml exec -T postgres psql -U postgres -d "$DRILL" -tAc \
  "SELECT count(*) FROM app.schema_migrations;"

# ۵.۳ — مقایسهٔ شمار رکوردها با دیتابیس اصلی (مثال tenants؛ دو عدد باید برابر باشند)
docker compose -f docker-compose.staging.yml exec -T postgres psql -U postgres -d "$DRILL"     -tAc \
  "SELECT count(*) FROM app.tenants;"
docker compose -f docker-compose.staging.yml exec -T postgres psql -U postgres -d relayforge -tAc \
  "SELECT count(*) FROM app.tenants;"
```

در پایان، دیتابیس تمرین را حذف کنید:

```bash
docker compose -f docker-compose.staging.yml exec -T postgres dropdb -U postgres "$DRILL"
```

نتیجهٔ تمرین (تاریخ، فایل بکاپ، سه عدد تأیید) را در گزارش عملیاتی ثبت کنید.

## ۶) چک‌لیست بازگشت

- [ ] بکاپ پیش از ارتقا گرفته شده و sha256 آن ثبت شده است.
- [ ] SHA نسخهٔ سالم شناسایی و checkout شده است.
- [ ] در صورت تغییر اسکیما: restore انجام و مقادیر ۵۹ و ۱۲ تأیید شده‌اند.
- [ ] `curl -fsS http://127.0.0.1:8020/api/v1/health` پاسخ 200 داده است.
- [ ] لاگ `web` و `worker` پس از بازگشت بدون خطای بحرانی است.
- [ ] هیچ دستوری از این سند روی محیط Production اجرا نشده است.
