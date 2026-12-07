import { navGroups } from "./views.js";

export const $ = id => document.getElementById(id);
export const fa = value => new Intl.NumberFormat("fa-IR").format(value ?? 0);
export const date = value =>
  value
    ? new Intl.DateTimeFormat("fa-IR", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Tehran",
      }).format(new Date(value))
    : "—";

export const platform = value =>
  ({
    TELEGRAM: "تلگرام",
    BALE: "بله",
    EITAA: "ایتا",
    RUBIKA_EXPERIMENTAL: "روبیکا",
    SOROUSH_EXPERIMENTAL: "سروش‌پلاس",
  }[value] || value);

export const state = value =>
  ({
    ACTIVE: "فعال",
    DISABLED: "غیرفعال",
    STOPPED: "متوقف‌شده",
    RETRY_WAIT: "در انتظار تلاش دوباره",
    PENDING_DELETION: "در انتظار حذف",
    READY: "آماده",
    SCHEDULED: "زمان‌بندی‌شده",
    SENT: "ارسال‌شده",
    FAILED: "ناموفق",
    UNCERTAIN: "نامطمئن",
    COMPLETED: "تکمیل‌شده",
    PENDING: "در صف",
    RUNNING: "در حال اجرا",
    SUCCEEDED: "موفق",
    EDITING: "پیش‌نویس",
    APPROVED: "تأییدشده",
    NEEDS_REVIEW: "نیازمند بازبینی",
    CANCELLED: "لغوشده",
    TRUE: "فعال",
    FALSE: "غیرفعال",
    STRICT: "سخت‌گیرانه",
    BALANCED: "متعادل (پیشنهادی)",
    CREATIVE: "خلاقانه",
    UNRESTRICTED: "کاملاً آزاد",
    CONFIRM_SENT: "تأیید ارسال‌شده (SENT)",
    CONFIRM_NOT_SENT_REQUEUE: "ارسال مجدد با پذیرش ریسک (RESEND)",
    DISCARD_DO_NOT_SEND: "انصراف و عدم ارسال (DISCARD_DO_NOT_SEND)",
    TENANT_FULL_LOGICAL: "پشتیبان کامل منطقی",
    TENANT_SETTINGS_EXPORT: "تنظیمات فضای کاری",
    DRAFT_ONLY: "فقط پیش‌نویس",
    APPROVAL_REQUIRED: "نیازمند تأیید",
    AUTO_PUBLISH_BY_POLICY: "انتشار خودکار",
  }[value] || value);

export function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const warningStates = new Set([
  "UNCERTAIN",
  "NEEDS_REVIEW",
  "RETRY_WAIT",
  "PENDING",
  "RUNNING",
  "DISABLED",
  "FALSE",
]);
const stoppedStates = new Set(["FAILED", "CANCELLED", "STOPPED", "PENDING_DELETION"]);

export function statusPill(status) {
  const tone = stoppedStates.has(status)
    ? " stopped"
    : warningStates.has(status)
      ? " warning"
      : "";
  return el("span", state(status) || "—", "pill" + tone);
}

export function maturityBadge(plat) {
  if (plat === "EITAA") return el("span", "فقط ارسال خروجی", "pill blue");
  if (String(plat).endsWith("_EXPERIMENTAL")) {
    return el("span", "آزمایشی — نیازمند تست زنده", "pill warning");
  }
  return el("span", "فعال GA", "pill");
}

export function bytes(value) {
  if (value == null) return "—";
  const [power, unit] =
    value >= 1024 ** 3
      ? [3, "گیگابایت"]
      : value >= 1024 ** 2
        ? [2, "مگابایت"]
        : [1, "کیلوبایت"];
  return fa(Math.round((value / 1024 ** power) * 10) / 10) + " " + unit;
}

export function ltr(value) {
  const node = el("bdi", value);
  node.dir = "ltr";
  return node;
}

const svgNS = "http://www.w3.org/2000/svg";
const strokes = [
  "M3 10l9-7 9 7v10H3z M9 20v-7h6v7",
  "M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5",
  "M3 11L21 3l-6 18-4-8z M11 13l10-10",
  "M4 6h16 M4 12h16 M4 18h16 M8 4v4 M16 10v4 M10 16v4",
  "M4 19h16 M7 16v-5 M12 16V5 M17 16V8",
  "M4 19V6h13v13z M8 3h12v13",
  "M3 5h18v14H3z M3 17l6-6 4 4 3-2 5 5",
  "M12 2v4 M12 18v4 M2 12h4 M18 12h4 M7 7h10v10H7z",
  "M5 3h10l4 4v14H5z M8 12h8 M8 16h5",
  "M5 7h14 M5 12h14 M5 17h14 M3 7h.01 M3 12h.01 M3 17h.01",
  "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z M8 12l3 3 5-6",
  "M18 8a6 6 0 0 0-12 0v5l-2 3h16l-2-3z M10 20h4",
];

export function icon(index) {
  return svgIcon(strokes[index % strokes.length]);
}

function svgIcon(d) {
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svgNS, "path");
  for (const [key, value] of Object.entries({
    d,
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.75",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  })) {
    path.setAttribute(key, value);
  }
  svg.append(path);
  return svg;
}

export function button(label, click, className = "btn-outline") {
  const node = el("button", label, className);
  node.type = "button";
  node.onclick = click;
  return node;
}

export function card(title, ...children) {
  const node = el("article", null, "card");
  if (title) {
    const head = el("div", null, "card-head");
    head.append(el("h3", title));
    node.append(head);
  }
  node.append(...children);
  return node;
}

export function meter(value, max, variant = "") {
  const wrap = el("div", null, "meter-bar");
  const fill = el("div", null, "meter-fill" + (variant ? " " + variant : ""));
  const pct = Math.min(100, Math.max(0, max ? (value / max) * 100 : 0));
  fill.style.width = pct.toFixed(1) + "%";
  wrap.append(fill);
  return wrap;
}

export function table(columns, items) {
  if (!items.length) return el("p", "رکوردی برای نمایش وجود ندارد.", "empty");
  const grid = el("table");
  const head = grid.createTHead().insertRow();
  for (const [label] of columns) {
    const heading = el("th", label);
    heading.scope = "col";
    head.append(heading);
  }
  const body = grid.createTBody();
  for (const row of items) {
    const line = body.insertRow();
    for (const [, read] of columns) {
      const value = typeof read === "function" ? read(row) : row[read];
      line.insertCell().append(
        value instanceof Node ? value : document.createTextNode(value ?? "—"),
      );
    }
  }
  const wrap = el("div", null, "table-wrap");
  wrap.append(grid);
  return wrap;
}

export function confirmAction(title, copy = "این عملیات با تأیید صریح شما انجام می‌شود.") {
  const dialog = $("confirmation");
  $("confirmation-title").textContent = title;
  $("confirmation-copy").textContent = copy;
  dialog.returnValue = "cancel";
  dialog.showModal();
  return new Promise(resolve =>
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "confirm"), {
      once: true,
    }),
  );
}

export function download(data, name, type) {
  const href = URL.createObjectURL(new Blob([data], { type }));
  const link = el("a");
  link.href = href;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function setOptions(input, items, label, placeholder = true) {
  const selected = new Set(Array.from(input.selectedOptions, option => option.value));
  input.replaceChildren(
    ...(placeholder && !input.multiple ? [new Option("انتخاب کنید...", "")] : []),
    ...items.map((item, index) => new Option(label(item, index), item.id, false, selected.has(item.id))),
  );
}

/* ===== Shared HTTP error vocabulary (T-009: 401/403/422/429/5xx) ===== */

const HTTP_ERRORS_FA = {
  401: "نشست شما معتبر نیست یا منقضی شده است؛ لطفاً دوباره وارد شوید.",
  403: "دسترسی به این عملیات برای نقش فعلی شما مجاز نیست.",
  422: "مقادیر ارسالی معتبر نیست؛ فیلدهای فرم را بازبینی کنید.",
  429: "تعداد درخواست‌ها از حد مجاز گذشته است؛ چند لحظه بعد دوباره تلاش کنید.",
};

const HTTP_ERROR_TITLES_FA = {
  401: "خطای نشست (۴۰۱)",
  403: "خطای دسترسی (۴۰۳)",
  422: "خطای اعتبارسنجی (۴۲۲)",
  429: "محدودیت نرخ درخواست (۴۲۹)",
};

export function httpErrorMessage(status, fallback) {
  const code = Number(status);
  if (HTTP_ERRORS_FA[code]) return HTTP_ERRORS_FA[code];
  if (code >= 500) return "خطای سمت سرور (HTTP " + fa(code) + ")؛ لطفاً بعداً دوباره تلاش کنید.";
  if (fallback) return fallback;
  return "درخواست انجام نشد؛ ارتباط با سرور را بررسی کنید.";
}

export function errorNotice(status, detail) {
  const code = Number(status) || 0;
  const box = el("div", null, "notice danger-zone");
  const title =
    HTTP_ERROR_TITLES_FA[code] ||
    (code >= 500 ? "خطای سرور (" + fa(code) + ")" : "خطای درخواست (" + fa(code) + ")");
  box.append(el("strong", title), el("p", detail || httpErrorMessage(code)));
  if (code === 401) box.append(el("p", "برای ادامه، خروج کنید و با حساب خود دوباره وارد شوید.", "view-subtitle"));
  if (code === 429) box.append(el("p", "پس از چند لحظه دوباره تلاش کنید.", "view-subtitle"));
  box.setAttribute("role", "alert");
  return box;
}

/* ===== Shared form primitives (T-009) ===== */

export function fieldError(message) {
  const node = el("span", message || "مقدار این فیلد معتبر نیست.", "pill stopped");
  node.setAttribute("role", "alert");
  return node;
}

function buildControl(def, kind) {
  if (kind === "textarea") {
    const area = el("textarea");
    area.rows = def.rows || 3;
    if (def.placeholder) area.placeholder = def.placeholder;
    return area;
  }
  if (kind === "pick" || kind === "select" || kind === "multi" || Array.isArray(kind)) {
    const select = el("select");
    if (kind === "multi") select.multiple = true;
    else if (!Array.isArray(kind)) select.add(new Option("انتخاب کنید...", ""));
    for (const entry of Array.isArray(kind) ? kind : def.options || []) {
      const [value, text] = Array.isArray(entry) ? entry : [entry, entry];
      select.add(new Option(text, value));
    }
    return select;
  }
  const input = el("input");
  const typed = ["password", "number", "email", "url", "range", "checkbox", "file"];
  if (typed.includes(kind)) input.type = kind;
  if (["password", "email", "url"].includes(kind)) input.dir = "ltr";
  if (def.placeholder) input.placeholder = def.placeholder;
  return input;
}

export function formField(spec, control) {
  const def = Array.isArray(spec)
    ? { name: spec[0], label: spec[1], kind: spec[2], optional: Boolean(spec[3]) }
    : spec || {};
  const kind = def.kind || "text";
  const input = control || buildControl(def, kind);
  if (!input.name && def.name) input.name = def.name;
  if (def.required) input.required = true;
  if (def.dir) input.dir = def.dir;
  const label = el("label", null, kind === "checkbox" ? "check-row" : "field");
  const text = el("span", def.label);
  if (def.optional) text.append(" (اختیاری)");
  if (kind === "checkbox") label.append(input, text);
  else label.append(text, input);
  const described = [];
  if (def.hint) {
    const hint = el("small", def.hint);
    if (def.name) hint.id = "hint-" + def.name;
    label.append(hint);
    if (hint.id) described.push(hint.id);
  }
  if (def.error) {
    const error = fieldError(def.error);
    if (def.name) error.id = "error-" + def.name;
    label.append(error);
    if (error.id) described.push(error.id);
  }
  if (described.length) input.setAttribute("aria-describedby", described.join(" "));
  return label;
}

/* ===== Empty and loading states (T-009) ===== */

export function emptyState(def = {}) {
  const box = el("div", null, "empty");
  const head = el("div");
  head.append(icon(def.glyph ?? 9), el("strong", def.title || "موردی برای نمایش نیست"));
  box.append(head);
  if (def.hint) box.append(el("div", def.hint));
  if (def.action) {
    const row = el("div");
    row.append(def.action);
    box.append(row);
  }
  return box;
}

export function loadingState(message) {
  const box = el("div", null, "empty");
  box.append(el("progress"), el("div", message || "در حال بارگذاری…"));
  box.setAttribute("role", "status");
  return box;
}

/* ===== App Shell: categorized right-hand studio menu (T-009) ===== */

const VIEW_ICONS = {
  support: "M12 3a9 9 0 0 0 0 18a9 9 0 0 0 0-18 M12 8a4 4 0 0 0 0 8a4 4 0 0 0 0-8 M5.6 5.6l3.6 3.6 M18.4 5.6l-3.6 3.6 M5.6 18.4l3.6-3.6 M18.4 18.4l-3.6-3.6",
  shop: "M6 7h12l1.2 12.2a1.6 1.6 0 0 1-1.6 1.8H6.4a1.6 1.6 0 0 1-1.6-1.8L6 7z M9 7V5.5a3 3 0 0 1 6 0V7",
  operations: "M4 5c0-1.66 3.58-3 8-3s8 1.34 8 3-3.58 3-8 3-8-1.34-8-3z M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5 M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6",
};

export function viewIcon(key) {
  return VIEW_ICONS[key] ? svgIcon(VIEW_ICONS[key]) : null;
}

export function groupSidebarNav(nav, groups) {
  const links = Array.from(nav.querySelectorAll("a[data-view]"));
  if (!links.length) return nav;
  const byView = new Map(links.map(link => [link.dataset.view, link]));
  for (const link of links) {
    const stroke = VIEW_ICONS[link.dataset.view];
    if (stroke && link.firstElementChild?.tagName?.toLowerCase() === "svg") {
      link.firstElementChild.replaceWith(svgIcon(stroke));
    }
  }
  const known = new Set();
  const children = [];
  for (const group of groups) {
    const members = group.views.filter(key => byView.has(key));
    if (!members.length) continue;
    children.push(el("span", group.label, "sidebar-caption"));
    for (const key of members) {
      children.push(byView.get(key));
      known.add(key);
    }
  }
  for (const link of links) if (!known.has(link.dataset.view)) children.push(link);
  nav.replaceChildren(...children);
  return nav;
}

const shellNav = document.querySelector(".sidebar nav");
if (shellNav) {
  const navObserver = new MutationObserver(() => {
    navObserver.disconnect();
    groupSidebarNav(shellNav, navGroups);
  });
  navObserver.observe(shellNav, { childList: true });
}
