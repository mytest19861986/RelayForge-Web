"""P1 E2E acceptance (T-016): login, tenant isolation, ticket lifecycle,
shop/orders behind the operator console's 4 independent grants, operator
ticket closing, and 360/768/1440 responsiveness with evidence screenshots.

Skips cleanly when playwright/chromium is unavailable (AC-016.5). No real
messenger/SMS/payment delivery is triggered (AC-016.1).
"""
import uuid

import pytest

pytest.importorskip("playwright.sync_api")

TEN = 20000
WIDTHS = (360, 768, 1440)


def goto_view(page, view, heading):
    page.locator(f'a[data-view="{view}"]').evaluate("node => node.click()")
    page.get_by_text(heading, exact=False).wait_for(state="visible", timeout=TEN)


def no_overflow(page):
    sw, iw = page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
    assert sw <= iw, f"horizontal overflow: scrollWidth={sw} > innerWidth={iw}"


def test_login_flow_and_http_only_cookie(browser, base_url, accounts, snap):
    context = browser.new_context()
    page = context.new_page()
    page.goto(base_url + "/")
    page.locator("#login").wait_for(state="visible", timeout=TEN)
    snap(page, "login_entry")
    page.fill('#login input[name="email"]', accounts["a"]["email"])
    page.fill('#login input[name="tenant_slug"]', accounts["a"]["slug"])
    page.fill('#login input[name="password"]', "WrongE2ePassword123!")
    page.click('#login button[type="submit"]')
    page.locator("#status").wait_for(state="visible", timeout=TEN)
    assert "احراز هویت" in page.locator("#status").inner_text()
    page.fill('#login input[name="password"]', accounts["password"])
    page.click('#login button[type="submit"]')
    page.locator("#studio").wait_for(state="visible", timeout=TEN)
    assert page.locator("#title").inner_text() == "نمای کلی"
    cookie = {item["name"]: item for item in context.cookies()}["rf_session"]
    assert cookie["httpOnly"] is True
    assert page.evaluate("() => localStorage.length") == 0
    snap(page, "login_success_dashboard")
    context.close()


def test_tenant_isolation(page_a, page_b, base_url, accounts):
    subject = f"تیکت ایزوله {uuid.uuid4().hex[:8]}"
    goto_view(page_a, "support", "ثبت تیکت پشتیبانی جدید")
    page_a.fill('input[name="subject"]', subject)
    page_a.fill('textarea[placeholder^="شرح کامل مشکل"]', "پیام آزمون ایزولاسیون مستأجرها")
    page_a.get_by_role("button", name="ثبت تیکت جدید").click()
    page_a.get_by_text(f"گفت‌وگو: {subject}").wait_for(state="visible", timeout=TEN)
    # separate cookie jars per context (AC-016.2)
    sessions = {
        page.context.cookies()[0]["value"] for page in (page_a, page_b)
    }
    assert len(sessions) == 2
    # User B must not see User A's ticket in its own list
    goto_view(page_b, "support", "ثبت تیکت پشتیبانی جدید")
    page_b.get_by_text("هنوز تیکتی در این فضای کاری").wait_for(state="visible", timeout=TEN)
    assert page_b.get_by_text(subject).count() == 0
    # User B's cookie is rejected against User A's workspace (RLS isolation)
    foreign = page_b.request.get(
        f"{base_url}/api/v1/workspaces/{accounts['a']['workspace']}/tickets")
    own = page_b.request.get(
        f"{base_url}/api/v1/workspaces/{accounts['b']['workspace']}/tickets")
    assert (foreign.status, own.status) == (404, 200)
    assert subject not in own.body().decode()


def test_ticket_reply_and_operator_close(page_a, page_op, snap):
    subject = f"تیکت پشتیبانی {uuid.uuid4().hex[:8]}"
    goto_view(page_a, "support", "ثبت تیکت پشتیبانی جدید")
    page_a.fill('input[name="subject"]', subject)
    page_a.fill('textarea[placeholder^="شرح کامل مشکل"]', "شرح مشکل برای پاسخ و بستن")
    page_a.get_by_role("button", name="ثبت تیکت جدید").click()
    page_a.get_by_text(f"گفت‌وگو: {subject}").wait_for(state="visible", timeout=TEN)
    page_a.fill('textarea[placeholder^="پاسخ خود را بنویسید"]', "پاسخ کاربر")
    page_a.get_by_role("button", name="ارسال پاسخ").click()
    page_a.get_by_text("پاسخ کاربر").first.wait_for(state="visible", timeout=TEN)
    # operator replies, changes status and closes the ticket
    page_op.locator('a[href="#tickets"]').evaluate("node => node.click()")
    page_op.get_by_role("row").filter(has_text=subject).get_by_role(
        "button", name="پاسخ / وضعیت").click()
    page_op.get_by_text(f"تیکت: {subject}").wait_for(state="visible", timeout=TEN)
    snap(page_op, "operator_ticket_reply")
    page_op.fill('textarea[placeholder^="متن پاسخ به مشتری"]', "پاسخ رسمی اپراتور پلتفرم")
    page_op.locator("select[name='status']").select_option(value="IN_PROGRESS")
    page_op.get_by_role("button", name="ارسال پاسخ و ذخیره وضعیت").click()
    page_op.get_by_text("پاسخ رسمی اپراتور پلتفرم").first.wait_for(state="visible", timeout=TEN)
    page_op.get_by_text("در حال بررسی").first.wait_for(state="visible", timeout=TEN)
    page_op.get_by_role("button", name="بستن تیکت").click()
    page_op.get_by_role("button", name="تأیید و اجرا").click()
    page_op.get_by_text("بسته", exact=True).first.wait_for(state="visible", timeout=TEN)
    # user A sees the operator's reply and the closed state
    goto_view(page_a, "support", "ثبت تیکت پشتیبانی جدید")
    page_a.get_by_role("row").filter(has_text=subject).get_by_role(
        "button", name="مشاهده گفت‌وگو").click()
    page_a.get_by_text(f"گفت‌وگو: {subject}").wait_for(state="visible", timeout=TEN)
    page_a.get_by_text("پاسخ رسمی اپراتور پلتفرم").wait_for(state="visible", timeout=TEN)
    assert page_a.get_by_text("بسته", exact=True).first.is_visible()
    assert page_a.get_by_text("این تیکت بسته شده است", exact=False).is_visible()
    assert page_a.locator('textarea[placeholder^="پاسخ خود"]').count() == 0


def test_shop_orders_and_four_independent_grants(page_a, page_op, snap):
    # allow_orders is off by default: the shop is gated for tenant A
    page_a.locator('a[data-view="shop"]').evaluate("node => node.click()")
    page_a.get_by_text("قابلیت فروشگاه برای این فضای کاری فعال نیست").wait_for(
        state="visible", timeout=TEN)
    # operator enables all four independent grants with an audit reason
    page_op.locator('a[href="#tenants"]').evaluate("node => node.click()")
    page_op.get_by_role("row").filter(has_text="e2e-alpha").get_by_role(
        "button", name="ویرایش سقف").click()
    page_op.get_by_text("ویرایش سقف پلن").wait_for(state="visible", timeout=TEN)
    for grant in ("allow_source", "allow_destination", "allow_orders", "allow_notification"):
        page_op.locator(f'input[name="{grant}"]').check()
    page_op.fill('textarea[name="reason"]', "فعال‌سازی فروشگاه برای آزمون E2E")
    page_op.get_by_role("button", name="ذخیره ۴ مجوز مستقل").click()
    row = page_op.get_by_role("row").filter(has_text="e2e-alpha")
    row.get_by_text("۴ از ۴ مجوز فعال").wait_for(state="visible", timeout=TEN)
    # grants persist independently: flipping only allow_source shows 3/4, then 4/4 again
    page_op.locator('input[name="allow_source"]').uncheck()
    page_op.fill('textarea[name="reason"]', "آزمون استقلال مجوز مبدأ")
    page_op.get_by_role("button", name="ذخیره ۴ مجوز مستقل").click()
    row.get_by_text("۳ از ۴ مجوز فعال").wait_for(state="visible", timeout=TEN)
    assert not page_op.locator('input[name="allow_source"]').is_checked()
    page_op.locator('input[name="allow_source"]').check()
    page_op.fill('textarea[name="reason"]', "بازگردانی مجوز مبدأ")
    page_op.get_by_role("button", name="ذخیره ۴ مجوز مستقل").click()
    row.get_by_text("۴ از ۴ مجوز فعال").wait_for(state="visible", timeout=TEN)
    snap(page_op, "operator_grants")
    # user A can now define a product and place an order
    page_a.locator('a[data-view="shop"]').evaluate("node => node.click()")
    page_a.get_by_text("تعریف کالا").wait_for(state="visible", timeout=TEN)
    page_a.fill('input[name="sku"]', f"e2e-book-{uuid.uuid4().hex[:8]}")
    page_a.fill('input[name="title"]', "کتاب آزمون E2E")
    page_a.fill('input[name="unit_price_rial"]', "250000")
    page_a.get_by_role("button", name="ثبت کالا").click()
    page_a.wait_for_function(
        "() => document.querySelectorAll('select[name=product_id] option').length > 1")
    page_a.locator("select[name='product_id']").select_option(index=1)
    page_a.fill('input[name="customer_name"]', "مشتری آزمون")
    page_a.fill('input[name="quantity"]', "2")
    page_a.get_by_role("button", name="ثبت سفارش و صدور پیش‌فاکتور").click()
    page_a.get_by_text("پیش‌فاکتور و جزئیات سفارش — مشتری آزمون").wait_for(
        state="visible", timeout=TEN)
    assert page_a.get_by_text("PROFORMA").first.is_visible()
    snap(page_a, "shop_order_proforma")


def test_responsive_360_768_1440(browser, base_url, page_a, page_op, snap):
    context = browser.new_context()
    page = context.new_page()
    for width in WIDTHS:
        page.set_viewport_size({"width": width, "height": 900})
        page.goto(base_url + "/")
        page.locator("#login").wait_for(state="visible", timeout=TEN)
        no_overflow(page)
        snap(page, f"login_{width}px")
    context.close()
    for width in WIDTHS:
        page_a.set_viewport_size({"width": width, "height": 900})
        if width <= 860:
            page_a.click("#menu")
            page_a.locator('a[data-view="dashboard"]').click()
        else:
            page_a.locator('a[data-view="dashboard"]').evaluate("node => node.click()")
        page_a.get_by_text("منابع فعال").first.wait_for(state="visible", timeout=TEN)
        no_overflow(page_a)
        snap(page_a, f"dashboard_{width}px")
        goto_view(page_a, "support", "ثبت تیکت پشتیبانی جدید")
        no_overflow(page_a)
        snap(page_a, f"support_{width}px")
    page_op.set_viewport_size({"width": 1440, "height": 900})
    no_overflow(page_op)
    snap(page_op, "operator_1440px")
