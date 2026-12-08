"use client";

/**
 * سفارش‌های فروشگاه کاربر (P2-NEXT-002).
 * GET /api/v1/workspaces/{wsId}/shop/orders؛ نمایش تمیز مطابق مرجع بصری.
 */

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ShoppingBag, LayoutDashboard, ArrowLeftRight, LifeBuoy, Bell, Package, Send } from "lucide-react";
import { DashboardShell, DataTable, EmptyState, type NavItem } from "@/lib/dash";
import { ApiError, listOrders, type ShopOrder } from "@/lib/api";

const ORDER_STATUS_FA: Record<string, string> = {
  NEW: "جدید",
  PAID: "پرداخت‌شده",
  FULFILLED: "تحویل‌شده",
  CANCELLED: "لغو‌شده",
};

function orderStatusChip(status: string): string {
  switch (status) {
    case "NEW":
      return "bg-sky/10 text-sky";
    case "PAID":
      return "bg-lemon/10 text-lemon";
    case "FULFILLED":
      return "bg-mint/10 text-mint";
    case "CANCELLED":
      return "bg-rose/10 text-rose";
    default:
      return "bg-dashSurface2 text-dashMuted";
  }
}

function fa(num: number): string {
  return num.toLocaleString("fa-IR");
}

function OrdersBody() {
  const params = useSearchParams();
  const wsId = params.get("ws");
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!wsId) return;
    setErr("");
    listOrders(wsId)
      .then((r) => setOrders(r.items))
      .catch((e) => setErr(e instanceof ApiError ? e.message : "خطا در بارگذاری سفارش‌ها"));
  }, [wsId]);

  if (!wsId) {
    return <EmptyState text="برای دیدن سفارش‌ها ابتدا وارد حساب کاربری شوید." />;
  }

  const nav: NavItem[] = [
    { href: `/dashboard?ws=${wsId}`, label: "نمای کلی", icon: LayoutDashboard },
    { href: `/dashboard?ws=${wsId}&view=sources`, label: "مبدأ پیام", icon: ArrowLeftRight, iconTone: "lemon" },
    { href: `/dashboard?ws=${wsId}&view=destinations`, label: "مقصد پیام", icon: Send },
    { href: `/tickets?ws=${wsId}`, label: "تیکت پشتیبانی", icon: LifeBuoy },
    { href: `/orders?ws=${wsId}`, label: "سفارش‌ها", icon: ShoppingBag },
  ];
  const bottomNav: NavItem[] = [
    { href: `/dashboard?ws=${wsId}`, label: "خانه", icon: LayoutDashboard },
    { href: `/dashboard?ws=${wsId}&view=sources`, label: "مبدأ", icon: ArrowLeftRight },
    { href: `/tickets?ws=${wsId}`, label: "پشتیبانی", icon: LifeBuoy },
    { href: `/orders?ws=${wsId}`, label: "سفارش‌ها", icon: ShoppingBag },
    { href: `/dashboard?ws=${wsId}&view=notifications`, label: "بیشتر", icon: Bell },
  ];

  const totalRial = orders.reduce((s, o) => s + (o.status !== "CANCELLED" ? o.total_amount_rial : 0), 0);

  return (
    <DashboardShell
      nav={nav}
      brand={{ title: "رله‌فورج", subtitle: "سفارش‌های فروشگاه" }}
      bottomNav={bottomNav}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold">سفارش‌ها</h1>
            <p className="mt-1 text-xs text-dashMuted">سفارش‌های ثبت‌شدهٔ حساب کاربری شما در فروشگاه رله‌فورج.</p>
          </div>
          <div className="rounded-xl border border-dashLine bg-dashSurface px-4 py-2.5 text-xs">
            <span className="text-dashMuted">جمع سفارش‌های فعال: </span>
            <span className="font-bold text-dashInk">{fa(totalRial)} ریال</span>
          </div>
        </div>

        {err ? <p className="rounded-lg bg-rose/10 px-3 py-2 text-xs text-rose">{err}</p> : null}

        <section>
          {orders.length === 0 ? (
            <EmptyState
              text="هنوز سفارشی ثبت نکرده‌اید."
              action={
                <Link href="/#plans" className="rounded-lg bg-rose px-4 py-2 text-xs font-bold text-dashBg">
                  مشاهدهٔ پلن‌ها
                </Link>
              }
            />
          ) : (
            <DataTable columns={["مشتری", "تماس", "وضعیت", "مبلغ (ریال)", "یادداشت رسید", "تاریخ ثبت"]}>
              {orders.map((o) => (
                <tr key={o.id} className="transition hover:bg-dashSurface2">
                  <td className="px-4 py-3 font-semibold">
                    <span className="flex items-center gap-2">
                      <Package className="size-4 text-dashMuted" aria-hidden />
                      {o.customer_name}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-dashMuted">{o.customer_contact}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold ${orderStatusChip(o.status)}`}>
                      {ORDER_STATUS_FA[o.status] ?? o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm font-bold tabular-nums">{fa(o.total_amount_rial)}</td>
                  <td className="max-w-[220px] truncate px-4 py-3 text-xs text-dashMuted">{o.receipt_note ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-dashMuted">
                    {new Date(o.created_at).toLocaleDateString("fa-IR")}
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-dashMuted">در حال بارگذاری…</p>}>
      <OrdersBody />
    </Suspense>
  );
}
