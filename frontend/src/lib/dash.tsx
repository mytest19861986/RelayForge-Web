"use client";

/**
 * اجزای مشترک پوستهٔ داشبورد RelayForge (P2-NEXT-002).
 * سبک بصری: سایدبار تیره ۲۸۰px + هدر شریکی + نوار پایین ۵ تبه روی موبایل.
 * بدون localStorage/sessionStorage؛ نشست فقط با کوکی HttpOnly سرور.
 */

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  ArrowLeftRight,
  LifeBuoy,
  ShoppingBag,
  Bell,
  MoreHorizontal,
  Menu,
  LogOut,
  X,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
}

export function statusColor(status: string): string {
  switch (status) {
    case "OPEN":
      return "bg-dashInfo/10 text-dashInfo";
    case "IN_PROGRESS":
      return "bg-dashAccent/10 text-dashAccentStrong";
    case "WAITING_CUSTOMER":
      return "bg-dashWarn/10 text-dashWarn";
    case "CLOSED":
      return "bg-dashOk/10 text-dashOk";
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

/** کارت KPI — عدد درشت + زیرنویس + نوار رنگی، مطابق مرجع بصری */
export function KpiCard({
  value,
  label,
  hint,
  tone = "accent",
}: {
  value: ReactNode;
  label: string;
  hint?: string;
  tone?: "accent" | "ok" | "warn" | "info" | "dark";
}) {
  const tones: Record<string, string> = {
    accent: "text-dashAccentStrong",
    ok: "text-dashOk",
    warn: "text-dashWarn",
    info: "text-dashInfo",
    dark: "text-dashInk",
  };
  const bars: Record<string, string> = {
    accent: "bg-dashAccent",
    ok: "bg-dashOk",
    warn: "bg-dashWarn",
    info: "bg-dashInfo",
    dark: "bg-dashInk/30",
  };
  return (
    <div className="relative overflow-hidden rounded-xl border border-dashLine bg-dashSurface p-4 shadow-[0_1px_2px_rgba(22,23,48,0.04)] sm:p-5">
      <span className={`absolute inset-y-0 right-0 w-1 ${bars[tone]}`} aria-hidden />
      <p className={`kpi-value text-2xl sm:text-[26px] ${tones[tone]}`}>{value}</p>
      <p className="mt-1 text-xs text-dashMuted">{label}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-dashMuted/70">{hint}</p> : null}
    </div>
  );
}

/** جدول استاندارد داشبورد با هدر روشن و ردیف‌های جدا با خط ظریف */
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
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-dashLine bg-dashSurface px-6 py-10 text-center">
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

/** پوستهٔ داشبورد: سایدبار تیره (دسکتاپ) / کشویی + نوار پایین (موبایل) */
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
  const router = useRouter();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const SidebarBody = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 pb-5 pt-6">
        {/* نشان رله‌فورج: دو شِورون روبه‌رو + گره مرکزی */}
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-dashDark2 text-dashOnDark">
          <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
            <path d="M8.5 7.5 5 11l3.5 3.5" stroke="#ff6b6b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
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
          className="ms-auto rounded-lg p-1.5 text-dashOnDarkMuted hover:bg-dashDark2 lg:hidden"
          aria-label="بستن منو"
        >
          <X className="size-5" />
        </button>
      </div>
      <nav className="dash-scroll flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {nav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition ${
              isActive(item.href)
                ? "bg-dashAccent/15 text-dashOnDark shadow-[inset_3px_0_0_0_#ff6b6b]"
                : "text-dashOnDarkMuted hover:bg-dashDark2 hover:text-dashOnDark"
            }`}
          >
            <item.icon className="size-[18px] shrink-0" aria-hidden />
            {item.label}
          </Link>
        ))}
      </nav>
      {footerAction ? (
        <div className="border-t border-white/10 p-4">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              footerAction.onClick();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2.5 text-xs font-semibold text-dashOnDarkMuted transition hover:border-dashAccent/40 hover:text-dashOnDark"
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
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      ) : null}

      {/* سایدبار: ثابت دسکتاپ، کشویی موبایل */}
      <aside
        data-open={open}
        className="dash-sidebar dash-safe-top fixed inset-y-0 right-0 z-40 flex w-[280px] flex-col"
      >
        {SidebarBody}
      </aside>

      {/* بدنهٔ اصلی */}
      <div className="lg:ms-[280px]">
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
        {bottomNav.map((item, i) => (
          <Link
            key={item.href}
            href={item.href}
            className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-semibold transition ${
              isActive(item.href) ? "text-dashAccentStrong" : "text-dashMuted"
            }`}
          >
            <item.icon className="size-5" aria-hidden />
            <span className="w-full truncate text-center">{item.label}</span>
            {i === bottomNav.length - 1 ? (
              <span className="absolute -top-1 right-1 size-1.5 rounded-full bg-dashAccent" aria-hidden />
            ) : null}
          </Link>
        ))}
      </nav>

      {/* رانتر پیش فرض برای استفادهٔ احتمالی آینده */}
      <span className="hidden" aria-hidden>{router ? "" : ""}</span>
    </div>
  );
}
