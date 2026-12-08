"use client";

/**
 * اجزای مشترک پوستهٔ داشبورد RelayForge (P2-NEXT-002 → 004).
 * P2-NEXT-004: تم تاریک پاستلی مطابق مرجع source-cast.ir/dashboard —
 * سایدبار ۲۵۶px راست‌چین با آیکون‌باکس‌های مربعی رنگی، آیتم فعال با
 * box-shadow inset 3px + گرادیانت پاستلی، دکمهٔ تمام‌عرض Rose «خروج»،
 * کارت‌های KPI با گرادیانت مورب ۱۴۵ درجه و دکمهٔ خنثی سطح ۲.
 * P2-NEXT-003: زیرمنوی بازشو + تشخیص آیتم فعال بر اساس pathname+query.
 * بدون localStorage/sessionStorage؛ نشست فقط با کوکی HttpOnly سرور.
 */

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  Menu,
  LogOut,
  X,
  ChevronDown,
} from "lucide-react";

export interface NavChild {
  href: string;
  label: string;
}

export interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  /** آیکون‌باکس مربعی رنگی مرجع (رنگ پاستلی) */
  iconTone?: IconTone;
  /** زیرمنوی بازشو (مثلاً گروه «ارسال پیام‌ها») */
  children?: NavChild[];
}

export type IconTone = "lavender" | "mint" | "lemon" | "pink" | "sky" | "rose" | "gold" | "violet";

const TONE_BOX: Record<IconTone, string> = {
  lavender: "bg-lavender/15 text-lavender",
  mint: "bg-mint/15 text-mint",
  lemon: "bg-lemon/15 text-lemon",
  pink: "bg-pinkPastel/15 text-pinkPastel",
  sky: "bg-sky/15 text-sky",
  rose: "bg-rose/15 text-rose",
  gold: "bg-gold/15 text-gold",
  violet: "bg-violet/15 text-violet",
};

export function statusColor(status: string): string {
  switch (status) {
    case "OPEN":
      return "bg-sky/10 text-sky";
    case "IN_PROGRESS":
      return "bg-violet/15 text-violet";
    case "WAITING_CUSTOMER":
      return "bg-lemon/10 text-lemon";
    case "CLOSED":
      return "bg-mint/10 text-mint";
    default:
      return "bg-dashSurface2 text-dashMuted";
  }
}

export const STATUS_FA: Record<string, string> = {
  OPEN: "باز",
  IN_PROGRESS: "در حال بررسی",
  WAITING_CUSTOMER: "در انتظار پاسخ شما",
  CLOSED: "بسته",
};

/** نوع گرادیانت کارت KPI — مورب ۱۴۵ درجهٔ پاستلی مطابق مرجع */
export type KpiTone = "lemon" | "mint" | "gold" | "violet";

const KPI_TONE_CLASS: Record<KpiTone, string> = {
  lemon: "dash-kpi dash-kpi-lemon",
  mint: "dash-kpi dash-kpi-mint",
  gold: "dash-kpi dash-kpi-gold",
  violet: "dash-kpi dash-kpi-violet",
};

const KPI_TONE_TEXT: Record<KpiTone, string> = {
  lemon: "text-lemon",
  mint: "text-mint",
  gold: "text-gold",
  violet: "text-violet",
};

/** کارت KPI — گرادیانت مورب ۱۴۵ درجه + حاشیهٔ رنگی شفاف ۲۵٪ مطابق مرجع */
export function KpiCard({
  value,
  label,
  hint,
  tone = "violet",
}: {
  value: ReactNode;
  label: string;
  hint?: string;
  tone?: KpiTone | "accent" | "ok" | "warn" | "info" | "dark";
}) {
  // تن‌های قدیمی به نزدیک‌ترین پاستل مرجع نگاشت می‌شوند
  const mapped: KpiTone =
    tone === "ok" || tone === "info"
      ? "mint"
      : tone === "warn"
        ? "lemon"
        : tone === "dark"
          ? "gold"
          : "violet";
  return (
    <div className={`${KPI_TONE_CLASS[mapped]} group`}>
      <p className={`kpi-value text-2xl sm:text-[26px] ${KPI_TONE_TEXT[mapped]}`}>{value}</p>
      <p className="mt-1 text-xs text-dashMuted">{label}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-dashMuted/70">{hint}</p> : null}
    </div>
  );
}

/** جدول استاندارد داشبورد تاریک با هدر سطح ۲ */
export function DataTable({
  columns,
  children,
}: {
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-dashLine bg-dashSurface">
      <table className="w-full min-w-[560px] border-collapse text-right text-sm">
        <thead>
          <tr className="border-b border-dashLine bg-dashSurface2/60">
            {columns.map((c) => (
              <th key={c} className="px-4 py-3 text-xs font-semibold text-dashMuted">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-dashLine">{children}</tbody>
      </table>
    </div>
  );
}

export function EmptyState({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-dashLineStrong bg-dashSurface px-6 py-10 text-center">
      <p className="text-sm text-dashMuted">{text}</p>
      {action}
    </div>
  );
}

/** برچسب وضعیت فارسی */
export function StatusChip({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusColor(status)}`}>
      {STATUS_FA[status] ?? status}
    </span>
  );
}

/** مقایسهٔ مستقل از ترتیب پارامترها: /dashboard?ws=a&view=b == /dashboard?view=b&ws=a */
function urlsEqual(current: string, href: string): boolean {
  const [pathA, queryA] = current.split("?");
  const [pathB, queryB] = href.split("?");
  if (pathA !== pathB) return false;
  const a = new URLSearchParams(queryA ?? "");
  const b = new URLSearchParams(queryB ?? "");
  const keys = new Set([...a.keys(), ...b.keys()]);
  for (const key of keys) {
    if ((a.get(key) ?? "") !== (b.get(key) ?? "")) return false;
  }
  return true;
}

/** آیکون‌باکس مربعی رنگی مرجع برای آیتم‌های سایدبار */
function IconBox({ icon: Icon, tone = "lavender" }: { icon: typeof LayoutDashboard; tone?: IconTone }) {
  return (
    <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${TONE_BOX[tone]}`}>
      <Icon className="size-[17px]" aria-hidden />
    </span>
  );
}

/** پوستهٔ داشبورد: سایدبار تیره پاستلی (دسکتاپ) / کشویی + نوار پایین (موبایل) */
export function DashboardShell({
  nav,
  brand,
  footerAction,
  bottomNav,
  children,
}: {
  nav: NavItem[];
  brand: { title: string; subtitle: string };
  footerAction?: { label: string; onClick: () => void };
  bottomNav: NavItem[];
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentUrl = pathname + (searchParams.toString() ? `?${searchParams.toString()}` : "");
  // گروه‌های باز: به‌صورت پیش‌فرض گروهِ حاوی آیتم فعال باز است
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  /** آیتم بدون query فعال است اگر pathname همان باشد؛ آیتم با query فقط با تطابق کامل (مسیر + پارامترها). */
  const isActive = (href: string): boolean => {
    if (href.includes("?")) return urlsEqual(currentUrl, href);
    return pathname === href || pathname.startsWith(`${href}/`);
  };
  const groupActive = (item: NavItem): boolean =>
    isActive(item.href) || (item.children?.some((child) => isActive(child.href)) ?? false);
  const isGroupOpen = (item: NavItem) => openGroups[item.href] ?? groupActive(item);

  // بستن کشویی موبایل با هر تغییر مسیر — حتی تغییر پارامتر query مثل ?view=
  useEffect(() => {
    setOpen(false);
  }, [pathname, searchParams]);

  const SidebarBody = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 pb-5 pt-6">
        {/* نشان رله‌فورج: دو شِورون روبه‌رو + گره مرکزی */}
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-dashSurface2 text-dashOnDark">
          <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
            <path d="M8.5 7.5 5 11l3.5 3.5" stroke="#c4b5fd" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M15.5 7.5 19 11l-3.5 3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <circle cx="12" cy="11" r="2" fill="currentColor" />
          </svg>
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold text-dashOnDark">{brand.title}</p>
          <p className="truncate text-[11px] text-dashOnDarkMuted">{brand.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="ms-auto rounded-lg p-1.5 text-dashOnDarkMuted hover:bg-dashSurface2 lg:hidden"
          aria-label="بستن منو"
        >
          <X className="size-5" />
        </button>
      </div>
      <nav className="dash-scroll flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {nav.map((item) =>
          item.children ? (
            <div key={item.href} className="rounded-xl">
              <button
                type="button"
                aria-expanded={isGroupOpen(item)}
                onClick={() => setOpenGroups((prev) => ({ ...prev, [item.href]: !isGroupOpen(item) }))}
                className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-semibold transition ${
                  groupActive(item)
                    ? "dash-item-active text-dashOnDark"
                    : "text-dashOnDarkMuted hover:bg-dashSurface2 hover:text-dashOnDark"
                }`}
              >
                <IconBox icon={item.icon} tone={item.iconTone ?? "lavender"} />
                <span className="flex-1 text-start">{item.label}</span>
                <ChevronDown
                  className={`size-4 shrink-0 transition-transform ${isGroupOpen(item) ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {isGroupOpen(item) ? (
                <div className="mb-1 mt-1 space-y-0.5 border-s border-dashLineStrong ps-2 ms-[19px]">
                  {item.children.map((child) => (
                    <Link
                      key={child.href}
                      href={child.href}
                      aria-current={isActive(child.href) ? "page" : undefined}
                      className={`block rounded-lg px-3 py-2 text-[12.5px] transition ${
                        isActive(child.href)
                          ? "bg-lavender/10 font-bold text-lavender"
                          : "text-dashOnDarkMuted hover:bg-dashSurface2 hover:text-dashOnDark"
                      }`}
                    >
                      {child.label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-semibold transition ${
                isActive(item.href)
                  ? "dash-item-active text-dashOnDark"
                  : "text-dashOnDarkMuted hover:bg-dashSurface2 hover:text-dashOnDark"
              }`}
            >
              <IconBox icon={item.icon} tone={item.iconTone ?? "lavender"} />
              {item.label}
            </Link>
          ),
        )}
      </nav>
      {footerAction ? (
        <div className="border-t border-dashLine p-4">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              footerAction.onClick();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose/10 px-3 py-2.5 text-xs font-bold text-rose transition hover:bg-rose/20"
          >
            <LogOut className="size-4" aria-hidden />
            {footerAction.label}
          </button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="dash-body min-h-dvh">
      {/* پس‌زمینهٔ تیره هنگام باز بودن کشویی موبایل */}
      {open ? (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      ) : null}

      {/* سایدبار: ثابت دسکتاپ (۲۵۶px مطابق مرجع)، کشویی موبایل (۲۸۰px) */}
      <aside
        data-open={open}
        className="dash-sidebar dash-safe-top fixed inset-y-0 right-0 z-40 hidden w-[256px] flex-col border-s border-dashLine lg:flex"
      >
        {SidebarBody}
      </aside>
      {/* کشویی موبایل: همان بدنه با عرض ۲۸۰px */}
      <aside
        data-open={open}
        className="dash-sidebar dash-safe-top fixed inset-y-0 right-0 z-40 flex w-[280px] flex-col lg:hidden"
        style={{ visibility: open ? "visible" : "hidden" }}
      >
        {SidebarBody}
      </aside>

      {/* بدنهٔ اصلی */}
      <div className="lg:ms-[256px]">
        {/* هدر شناور موبایل */}
        <header className="dash-safe-top sticky top-0 z-20 border-b border-dashLine bg-dashBg/90 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <p className="text-sm font-bold text-dashInk">{brand.title}</p>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex size-11 items-center justify-center rounded-xl bg-dashSurface2 text-dashMuted"
              aria-label="باز کردن منو"
            >
              <Menu className="size-5" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          {children}
        </main>
      </div>

      {/* نوار پایین موبایل */}
      <nav className="dash-tabbar fixed inset-x-0 bottom-0 z-30 flex border-t border-dashLine bg-dashSurface/95 backdrop-blur lg:hidden">
        {bottomNav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(item.href) ? "page" : undefined}
            className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-semibold transition ${
              isActive(item.href) ? "text-lavender" : "text-dashMuted"
            }`}
          >
            <item.icon className="size-5" aria-hidden />
            <span className="w-full truncate text-center">{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
