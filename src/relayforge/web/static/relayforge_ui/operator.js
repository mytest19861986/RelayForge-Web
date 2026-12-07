import {
  $,
  el,
  button,
  card,
  table,
  fa,
  ltr,
  statusPill,
  date,
  icon,
  confirmAction,
  formField,
  fieldError,
  errorNotice,
  httpErrorMessage,
  loadingState,
  emptyState,
} from "./components.js";

const TICKET_STATUS_FA = {
  OPEN: "باز",
  IN_PROGRESS: "در حال بررسی",
  WAITING_CUSTOMER: "در انتظار مشتری",
  CLOSED: "بسته",
};

export function mountOperator(status) {
  $("entry").hidden = true;
  const root = $("operator");
  root.hidden = false;
  let renderVersion = 0;
  let ticketVersion = 0;
  let signedIn = false;
  const trail = [];

  const banner = el("div", null, "operator-banner");
  const titleBox = el("div");
  titleBox.append(
    el("h1", "پنل سوپرادمین / اپراتور پلتفرم"),
    el("p", "کنترل سطح پلتفرم، مدیریت مستأجرها و تنظیم سقف پلن OPERATOR_PLAN"),
  );
  const home = el("a", "بازگشت به ورود استودیو");
  home.href = "/";
  banner.append(titleBox, home);
  root.replaceChildren(banner);

  const noticeBox = el("div", null, "stack");

  function networkNotice(text) {
    const box = el("div", null, "notice danger-zone");
    box.append(el("strong", "خطای ارتباط با سرور"), el("p", text));
    box.setAttribute("role", "alert");
    return box;
  }

  function reportError(error) {
    status(error.message);
    noticeBox.replaceChildren(error.status ? errorNotice(error.status) : networkNotice(error.message));
  }

  function clearAlerts(scope) {
    for (const node of scope.querySelectorAll('[role="alert"]')) node.remove();
  }

  async function api(path, method = "GET", data) {
    const headers = {};
    if (method !== "GET") {
      headers["Content-Type"] = "application/json";
      headers["Idempotency-Key"] = crypto.randomUUID();
    }
    let result;
    try {
      result = await fetch("/api/v1/operator" + path, {
        method,
        headers,
        credentials: "same-origin",
        body: data === undefined ? undefined : JSON.stringify(data),
      });
    } catch {
      throw Error("ارتباط با سرور برقرار نشد؛ اتصال شبکه را بررسی کنید.");
    }
    if (!result.ok) {
      let msg = "";
      try {
        msg = (await result.json()).error?.message_fa || "";
      } catch {
        // ignore parse errors
      }
      const error = Error(msg || httpErrorMessage(result.status));
      error.status = result.status;
      if (signedIn && (result.status === 401 || result.status === 403) && path !== "/login") {
        resetSession();
      }
      throw error;
    }
    return result.json();
  }

  function makeForm(fields, submitLabel, onSubmit, validate) {
    const box = el("form", null, "form-stack");
    const inputs = {};
    for (const [name, label, kind, value, placeholder] of fields) {
      const field = formField({ name, label, kind, placeholder, required: true });
      const input = field.querySelector("input,textarea");
      if (kind === "number") {
        input.min = "0";
        input.step = "1";
      }
      if (name === "slug") input.dir = "ltr";
      if (value != null && value !== "") input.value = value;
      inputs[name] = input;
      box.append(field);
    }
    const action = el("button", submitLabel, "btn-primary");
    action.type = "submit";
    box.append(action);
    box.onsubmit = async event => {
      event.preventDefault();
      if (action.disabled) return;
      action.disabled = true;
      const value = {};
      for (const [name] of fields) value[name] = String(inputs[name].value).trim();
      const problems = validate ? validate(value) : null;
      if (problems) {
        clearAlerts(box);
        for (const name in problems) inputs[name].parentNode.append(fieldError(problems[name]));
        action.disabled = false;
        return;
      }
      for (const input of Object.values(inputs)) if (input.type === "password") input.value = "";
      try {
        await onSubmit(value);
      } catch (error) {
        reportError(error);
      } finally {
        action.disabled = false;
      }
    };
    return box;
  }

  const authCard = card(
    "ورود اپراتور پلتفرم",
    el("p", "نشست اپراتور در سرور با کوکی امن HttpOnly ثبت می‌شود و توکن در مرورگر ذخیره نمی‌گردد.", "notice info"),
    makeForm([["token", "کلید دسترسی اپراتور", "password", "", "demo-operator-token"]], "ورود به پنل اپراتور", async values => {
      await api("/login", "POST", { token: values.token });
      signedIn = true;
      authWrap.hidden = true;
      consoleGrid.hidden = false;
      logAudit("ورود اپراتور", "نشست امن HttpOnly", "ورود موفق؛ توکن در مرورگر ذخیره نشد.");
      status("ورود به پنل اپراتور با موفقیت انجام شد.");
      await refresh();
    }, values => (values.token ? null : { token: "کلید دسترسی الزامی است." })),
  );
  const authWrap = el("div", null, "auth-wrap");
  authCard.style.width = "min(440px, 100%)";
  authWrap.append(authCard);

  const consoleGrid = el("div", null, "operator-grid");
  consoleGrid.hidden = true;

  const side = el("aside", null, "sidebar");
  side.append(el("div", "اپراتور پلتفرم", "sidebar-caption"));
  const sideNav = el("nav");
  const listLink = el("a", null);
  listLink.href = "#tenants";
  listLink.setAttribute("aria-current", "page");
  listLink.append(icon(0), document.createTextNode("مدیریت مستأجرها"));
  const ticketsLink = el("a", null);
  ticketsLink.href = "#tickets";
  ticketsLink.append(icon(9), document.createTextNode("تیکت‌های پشتیبانی"));
  const auditLink = el("a", null);
  auditLink.href = "#audit";
  auditLink.append(icon(10), document.createTextNode("دفتر عملیات (ممیزی)"));
  const createBtnNav = el("a", null);
  createBtnNav.href = "#create";
  createBtnNav.append(icon(1), document.createTextNode("ایجاد مستأجر جدید"));
  const exitLink = el("a", null);
  exitLink.href = "#exit";
  exitLink.append(icon(11), document.createTextNode("خروج از پنل"));
  sideNav.append(listLink, ticketsLink, auditLink, createBtnNav, exitLink);
  side.append(sideNav);

  const centerCol = el("div", null, "stack");
  const toolbar = el("div", null, "toolbar");
  const search = el("input");
  search.type = "search";
  search.placeholder = "جست‌وجو در مستأجرها (نام یا شناسه Slug)...";
  search.style.maxWidth = "320px";
  search.onchange = () => refresh().catch(error => status(error.message));

  const creationDialog = el("dialog", null, "modal-dialog");
  const creationBody = el("div", null, "modal-body");
  creationBody.append(
    el("h2", "ایجاد مستأجر جدید"),
    makeForm(
      [
        ["display_name", "نام سازمان / مستأجر", "text", "", "رسانه آفتاب"],
        ["slug", "شناسه لاتین (Slug)", "text", "", "org-aftab"],
        ["owner_email", "ایمیل مالک", "email", "", "owner@company.ir"],
        ["owner_display_name", "نام کامل مالک", "text", "", "مهدی رحمانی"],
        ["owner_password", "گذرواژه اولیه (حداقل ۱۲ کاراکتر)", "password", "", "••••••••••••"],
      ],
      "ایجاد مستأجر و فضای کاری",
      async item => {
        await api("/tenants", "POST", item);
        creationDialog.close();
        logAudit("ایجاد مستأجر", item.display_name, "مالک: " + item.owner_email);
        status("مستأجر جدید و فضای کاری پیش‌فرض با موفقیت ایجاد شدند.");
        await refresh();
      },
      values => {
        const problems = {};
        if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(values.slug)) {
          problems.slug = "شناسه باید ۲ تا ۶۳ کاراکتر لاتین کوچک، عدد یا خط تیره باشد.";
        }
        if (!/^[^\s@]+@[^\s@]+$/.test(values.owner_email)) {
          problems.owner_email = "ایمیل مالک معتبر نیست.";
        }
        if (values.owner_password.length < 12) {
          problems.owner_password = "گذرواژه باید حداقل ۱۲ کاراکتر باشد.";
        }
        return Object.keys(problems).length ? problems : null;
      },
    ),
    button("بستن", () => creationDialog.close(), "btn-outline"),
  );
  creationDialog.append(creationBody);

  createBtnNav.onclick = e => {
    e.preventDefault();
    creationDialog.showModal();
  };
  listLink.onclick = e => {
    e.preventDefault();
    quotaHost.replaceChildren(renderDefaultQuota());
    refresh().catch(err => reportError(err));
  };
  async function loadOperatorTickets() {
    const generation = ++ticketVersion;
    tableHost.replaceChildren(loadingState("در حال دریافت تیکت‌های پشتیبانی…"));
    let res;
    try {
      res = await api("/tickets");
    } catch (error) {
      reportError(error);
      if (generation === ticketVersion) {
        tableHost.replaceChildren(el("p", "بارگذاری تیکت‌ها ناموفق بود.", "empty"));
      }
      return;
    }
    if (generation !== ticketVersion) return;
    const items = res.items || [];
    tableHost.replaceChildren(
      items.length
        ? table(
            [
              ["مستأجر", "tenant_name"],
              ["موضوع", "subject"],
              ["وضعیت", it => el("span", TICKET_STATUS_FA[it.status] || it.status, "pill")],
              ["بروزرسانی", it => date(it.updated_at)],
              ["عملیات", it => button("پاسخ / وضعیت", () => openOperatorTicket(it.id).catch(err => reportError(err)), "btn-outline btn-sm")],
            ],
            items,
          )
        : emptyState({ glyph: 6, title: "تیکتی برای رسیدگی وجود ندارد.", hint: "تیکت‌های جدید از فضای کاری مشتریان ثبت می‌شوند." }),
    );
  }
  async function openOperatorTicket(id) {
    const generation = ++ticketVersion;
    quotaHost.replaceChildren(loadingState("در حال بارگذاری گفت‌وگوی تیکت…"));
    let tk;
    try {
      tk = await api("/tickets/" + encodeURIComponent(id));
    } catch (error) {
      reportError(error);
      if (generation === ticketVersion) quotaHost.replaceChildren(renderDefaultQuota());
      return;
    }
    if (generation !== ticketVersion) return;
    const msgs = el("div", null, "stack");
    for (const m of tk.messages || []) {
      const box = el("div", null, "notice");
      const who = (m.author_role === "OPERATOR" ? "اپراتور" : "کاربر") + (m.author_label ? " · " + m.author_label : "");
      box.append(el("strong", who + " — " + date(m.created_at)), el("p", m.body_text));
      msgs.append(box);
    }
    const areaField = formField({ name: "message", label: "پاسخ اپراتور", kind: "textarea", rows: 3, placeholder: "متن پاسخ به مشتری…" });
    const area = areaField.querySelector("textarea");
    const sel = el("select");
    for (const st of ["WAITING_CUSTOMER", "IN_PROGRESS", "OPEN", "CLOSED"]) {
      const opt = el("option", TICKET_STATUS_FA[st]);
      opt.value = st;
      if (st === tk.status) opt.selected = true;
      sel.append(opt);
    }
    const statusField = formField({ name: "status", label: "وضعیت تیکت پس از ثبت", kind: "select" }, sel);
    const form = el("form", null, "stack");
    const sendBtn = el("button", "ارسال پاسخ و ذخیره وضعیت", "btn-primary");
    sendBtn.type = "submit";
    const closeBtn = button("بستن تیکت", async () => {
      if (!(await confirmAction("بستن تیکت", "تیکت «" + tk.subject + "» بسته می‌شود."))) return;
      if (closeBtn.disabled) return;
      closeBtn.disabled = true;
      try {
        await api("/tickets/" + encodeURIComponent(id) + "/status", "PATCH", { status: "CLOSED" });
        logAudit("بستن تیکت", tk.tenant_name + " · " + tk.subject, "وضعیت به CLOSED تغییر کرد.");
        status("تیکت بسته شد.");
        await loadOperatorTickets();
        await openOperatorTicket(id);
      } catch (error) {
        reportError(error);
      } finally {
        closeBtn.disabled = false;
      }
    });
    form.append(areaField, statusField, sendBtn, closeBtn);
    form.onsubmit = async e => {
      e.preventDefault();
      if (sendBtn.disabled) return;
      sendBtn.disabled = true;
      clearAlerts(form);
      const text = area.value.trim();
      if (text.length > 4000) {
        areaField.append(fieldError("پاسخ حداکثر ۴۰۰۰ کاراکتر می‌تواند باشد."));
        sendBtn.disabled = false;
        return;
      }
      if (!text && sel.value === tk.status) {
        areaField.append(fieldError("متن پاسخ خالی است یا وضعیت تیکت را تغییر دهید."));
        sendBtn.disabled = false;
        return;
      }
      try {
        if (text) {
          await api("/tickets/" + encodeURIComponent(id) + "/reply", "POST", { message: text, status: sel.value });
          logAudit("پاسخ به تیکت", tk.tenant_name + " · " + tk.subject, "وضعیت پس از پاسخ: " + sel.value);
        } else {
          await api("/tickets/" + encodeURIComponent(id) + "/status", "PATCH", { status: sel.value });
          logAudit("تغییر وضعیت تیکت", tk.tenant_name + " · " + tk.subject, "وضعیت جدید: " + sel.value);
        }
        status("تیکت به‌روزرسانی شد.");
        await loadOperatorTickets();
        await openOperatorTicket(id);
      } catch (err) {
        reportError(err);
      } finally {
        sendBtn.disabled = false;
      }
    };
    quotaHost.replaceChildren(card("تیکت: " + tk.subject, el("span", TICKET_STATUS_FA[tk.status] || tk.status, "pill"), msgs, form));
  }
  ticketsLink.onclick = e => {
    e.preventDefault();
    quotaHost.replaceChildren(renderDefaultQuota());
    loadOperatorTickets().catch(err => reportError(err));
  };
  auditLink.onclick = e => {
    e.preventDefault();
    renderTrail();
  };
  exitLink.onclick = async e => {
    e.preventDefault();
    try {
      await api("/logout", "POST", {});
    } catch (_) {}
    resetSession();
    status("از پنل اپراتور خارج شدید.");
  };

  toolbar.append(
    button("+ ایجاد مستأجر جدید", () => creationDialog.showModal(), "btn-primary"),
    search,
    button("بروزرسانی", () => refresh().catch(err => status(err.message)), "btn-outline"),
  );

  const tableHost = el("div");
  centerCol.append(noticeBox, card("مدیریت مستأجرها (Tenants)", toolbar, tableHost));

  const quotaHost = el("div", null, "stack");
  function renderDefaultQuota() {
    return card(
      "سقف پلن اپراتور (OPERATOR_PLAN)",
      el("span", "قفل‌شده در دیتابیس (RF007)", "pill"),
      el("p", "برای ویرایش سقف روزانه و ماهانه هر سازمان، روی دکمه «ویرایش سقف» در جدول کلیک کنید.", "empty"),
      el("div", "بازه نگهداری فیزیکی PITR: ۱۴ روز", "notice"),
    );
  }
  quotaHost.replaceChildren(renderDefaultQuota());

  function logAudit(action, target, detail) {
    trail.unshift({ at: new Date().toISOString(), action, target, detail });
    if (trail.length > 40) trail.pop();
  }

  function renderTrail() {
    quotaHost.replaceChildren(
      card(
        "دفتر عملیات اپراتور (نشست جاری)",
        el("p", "هر عملیات اپراتور به‌صورت تغییرناپذیر در ممیزی سرور ثبت می‌شود؛ این نما خلاصهٔ عملیات همین نشست مرورگر است.", "notice info"),
        trail.length
          ? table(
              [
                ["زمان", entry => date(entry.at)],
                ["عملیات", "action"],
                ["هدف", "target"],
                ["جزئیات / دلیل", "detail"],
              ],
              trail,
            )
          : emptyState({ glyph: 10, title: "هنوز عملیاتی ثبت نشده است.", hint: "با انجام هر عملیات، دلیل و جزئیات آن در این دفتر ظاهر می‌شود." }),
      ),
    );
  }

  function grantSummary(item) {
    const enabled = ["allow_source", "allow_destination", "allow_orders", "allow_notification"].filter(key => item.grants?.[key]).length;
    return el("span", fa(enabled) + " از ۴ مجوز فعال", "pill" + (enabled === 4 ? "" : " warning"));
  }

  function resetSession() {
    renderVersion++;
    ticketVersion++;
    signedIn = false;
    trail.length = 0;
    search.value = "";
    noticeBox.replaceChildren();
    if (creationDialog.open) creationDialog.close();
    consoleGrid.hidden = true;
    tableHost.replaceChildren();
    quotaHost.replaceChildren(renderDefaultQuota());
    authWrap.hidden = false;
  }

  function openQuotaEditor(item) {
    const grantsForm = el("form", null, "form-stack");
    const grantDefs = [
      ["allow_source", "مجوز مبدأ (Source)"],
      ["allow_destination", "مجوز مقصد (Destination)"],
      ["allow_orders", "مجوز سفارش (Orders)"],
      ["allow_notification", "مجوز اعلان (Notification)"],
    ];
    const grantBoxes = {};
    for (const [key, label] of grantDefs) {
      const wrap = el("label", null, "field");
      const cb = el("input");
      cb.type = "checkbox";
      cb.name = key;
      cb.checked = key === "allow_orders" ? Boolean(item.grants?.[key]) : item.grants?.[key] !== false;
      grantBoxes[key] = cb;
      wrap.append(cb, document.createTextNode(" " + label + " — وضعیت فعلی: "));
      wrap.append(statusPill(cb.checked ? "TRUE" : "FALSE"));
      grantsForm.append(wrap);
    }
    const reasonField = formField({
      name: "reason",
      label: "دلیل تغییر (الزامی برای ممیزی)",
      kind: "textarea",
      rows: 2,
      placeholder: "مثلاً: درخواست مشتری در تیکت پشتیبانی",
    });
    const reasonInput = reasonField.querySelector("textarea");
    grantsForm.append(reasonField);
    const saveGrantsBtn = el("button", "ذخیره ۴ مجوز مستقل", "btn-primary");
    saveGrantsBtn.type = "submit";
    grantsForm.append(saveGrantsBtn);
    grantsForm.onsubmit = async e => {
      e.preventDefault();
      if (saveGrantsBtn.disabled) return;
      saveGrantsBtn.disabled = true;
      clearAlerts(grantsForm);
      const reason = reasonInput.value.trim();
      if (reason.length < 8) {
        reasonField.append(fieldError("دلیل ممیزی باید حداقل ۸ کاراکتر باشد."));
        saveGrantsBtn.disabled = false;
        return;
      }
      const after = Object.fromEntries(grantDefs.map(([key]) => [key, grantBoxes[key].checked]));
      try {
        await api("/tenants/" + encodeURIComponent(item.id) + "/grants", "PUT", {
          allow_source: grantBoxes.allow_source.checked,
          allow_destination: grantBoxes.allow_destination.checked,
          allow_orders: grantBoxes.allow_orders.checked,
          allow_notification: grantBoxes.allow_notification.checked,
        });
        logAudit("به‌روزرسانی ۴ مجوز مستقل", item.display_name, "دلیل: " + reason + " — " + grantDefs.map(([k]) => (after[k] ? "روشن" : "خاموش") + ": " + k).join("، "));
        status("مجوزهای مستأجر با ثبت ممیزی ذخیره شدند.");
        await refresh();
        openQuotaEditor({ ...item, grants: after });
      } catch (err) {
        reportError(err);
      } finally {
        saveGrantsBtn.disabled = false;
      }
    };

    quotaHost.replaceChildren(
      card(
        "ویرایش سقف پلن و مجوزها · " + item.display_name,
        el("span", "OPERATOR_PLAN", "pill"),
        makeForm(
          [
            ["daily_max_cost_micros", "سقف روزانه AI (میکرو-دلار)", "number", item.daily_max_cost_micros],
            ["monthly_max_cost_micros", "سقف ماهانه AI (میکرو-دلار)", "number", item.monthly_max_cost_micros],
          ],
          "ذخیره سقف پلن",
          async value => {
            if (!(await confirmAction("به‌روزرسانی سقف پلن", item.display_name))) return;
            await api("/tenants/" + encodeURIComponent(item.id) + "/plan-quotas", "PUT", {
              daily_max_cost_micros: Number(value.daily_max_cost_micros),
              monthly_max_cost_micros: Number(value.monthly_max_cost_micros),
            });
            logAudit("به‌روزرسانی سقف پلن", item.display_name, "روزانه " + fa(Number(value.daily_max_cost_micros)) + " و ماهانه " + fa(Number(value.monthly_max_cost_micros)) + " میکرو-دلار");
            status("سقف پلن اپراتور با موفقیت ذخیره شد.");
            await refresh();
            openQuotaEditor({ ...item, daily_max_cost_micros: Number(value.daily_max_cost_micros), monthly_max_cost_micros: Number(value.monthly_max_cost_micros) });
          },
          values => {
            const problems = {};
            if (!/^\d+$/.test(values.daily_max_cost_micros)) problems.daily_max_cost_micros = "عدد صحیح نامنفی (میکرو-دلار) وارد کنید.";
            if (!/^\d+$/.test(values.monthly_max_cost_micros)) problems.monthly_max_cost_micros = "عدد صحیح نامنفی (میکرو-دلار) وارد کنید.";
            return Object.keys(problems).length ? problems : null;
          },
        ),
        grantsForm,
        el("div", "بازه نگهداری فیزیکی PITR: ۱۴ روز", "notice"),
      ),
    );
  }

  async function refresh(cursor = "") {
    const generation = ++renderVersion;
    tableHost.replaceChildren(loadingState("در حال بارگذاری مستأجرها…"));
    let response;
    try {
      response = await api(
        "/tenants?" + new URLSearchParams({ q: search.value, ...(cursor ? { cursor } : {}) }),
      );
    } catch (error) {
      reportError(error);
      if (generation === renderVersion) tableHost.replaceChildren(el("p", "بارگذاری مستأجرها ناموفق بود.", "empty"));
      return;
    }
    if (generation !== renderVersion) return;
    const rows = response.items || [];
    tableHost.replaceChildren(
      rows.length
        ? table(
            [
              ["نام مستأجر", "display_name"],
              ["شناسه (Slug)", item => ltr(item.slug)],
              ["وضعیت", item => statusPill(item.status)],
              ["تاریخ ایجاد", item => date(item.created_at)],
              ["سقف روزانه", item => fa(item.daily_max_cost_micros)],
              ["سقف ماهانه", item => fa(item.monthly_max_cost_micros)],
              ["مجوزها", item => grantSummary(item)],
              ["عملیات", item => button("ویرایش سقف", () => openQuotaEditor(item), "btn-outline btn-sm")],
            ],
            rows,
          )
        : emptyState({ glyph: 4, title: "مستأجری یافت نشد.", hint: "عبارت جست‌وجو را تغییر دهید یا مستأجر جدیدی بسازید." }),
    );
    if (response.page_info?.next_cursor) {
      tableHost.append(
        button("صفحه بعد", () => refresh(response.page_info.next_cursor).catch(e => reportError(e)), "btn-outline btn-sm"),
      );
    }
  }

  consoleGrid.append(side, centerCol, quotaHost);
  root.append(noticeBox, authWrap, consoleGrid, creationDialog);
}
