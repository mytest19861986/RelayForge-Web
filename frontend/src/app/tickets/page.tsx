"use client";

/**
 * تیکت‌های پشتیبانی کاربر (P2-NEXT-002).
 * GET/POST /api/v1/workspaces/{wsId}/tickets + پیام‌ها؛ رابط تمیز مطابق مرجع بصری.
 */

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LifeBuoy, Plus, Send, LayoutDashboard, ArrowLeftRight, ShoppingBag, Bell } from "lucide-react";
import { DashboardShell, DataTable, EmptyState, StatusChip, type NavItem } from "@/lib/dash";
import {
  ApiError,
  listTickets,
  getTicket,
  createTicket,
  replyTicket,
  type Ticket,
  type TicketMessage,
} from "@/lib/api";

function TicketsBody() {
  const params = useSearchParams();
  const wsId = params.get("ws");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState<Ticket & { messages: TicketMessage[] } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // فرم تیکت جدید
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");

  useEffect(() => {
    if (!wsId) return;
    setErr("");
    listTickets(wsId)
      .then((r) => setTickets(r.items))
      .catch((e) => setErr(e instanceof ApiError ? e.message : "خطا در بارگذاری تیکت‌ها"));
  }, [wsId]);

  const openTicket = (id: string) => {
    if (!wsId) return;
    getTicket(wsId, id)
      .then(setSelected)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "خطا در باز کردن تیکت"));
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!wsId) return;
    setBusy(true);
    setErr("");
    try {
      await createTicket(wsId, subject.trim(), message.trim());
      setSubject("");
      setMessage("");
      const r = await listTickets(wsId);
      setTickets(r.items);
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "خطا در ثبت تیکت");
    } finally {
      setBusy(false);
    }
  };

  const sendReply = async () => {
    if (!wsId || !selected || !reply.trim()) return;
    setBusy(true);
    try {
      await replyTicket(wsId, selected.id, reply.trim());
      setReply("");
      const t = await getTicket(wsId, selected.id);
      setSelected(t);
      const r = await listTickets(wsId);
      setTickets(r.items);
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "خطا در ارسال پیام");
    } finally {
      setBusy(false);
    }
  };

  if (!wsId) {
    return <EmptyState text="برای دیدن تیکت‌ها ابتدا وارد حساب کاربری شوید." />;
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

  return (
    <DashboardShell
      nav={nav}
      brand={{ title: "رله‌فورج", subtitle: "پشتیبانی حساب کاربری" }}
      bottomNav={bottomNav}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-lg font-bold">تیکت‌های پشتیبانی</h1>
          <p className="mt-1 text-xs text-dashMuted">سؤال یا مشکلی دارید؟ تیکت ثبت کنید تا تیم پشتیبانی پاسخ دهد.</p>
        </div>

        {err ? <p className="rounded-lg bg-rose/10 px-3 py-2 text-xs text-rose">{err}</p> : null}

        {/* فرم تیکت جدید */}
        <form onSubmit={submit} className="space-y-3 rounded-xl border border-dashLine bg-dashSurface p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Plus className="size-4 text-rose" aria-hidden /> ثبت تیکت جدید
          </h2>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="موضوع (مثلاً: مشکل در اتصال کانال)"
            required
            minLength={2}
            maxLength={200}
            className="w-full rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3.5 py-2.5 text-sm outline-none focus:border-lavender"
          />
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="شرح کامل مشکل یا سؤال…"
            required
            minLength={2}
            maxLength={4000}
            rows={4}
            className="w-full rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3.5 py-2.5 text-sm outline-none focus:border-lavender"
          />
          <button
            type="submit"
            disabled={busy}
            className="flex items-center gap-1.5 rounded-lg bg-rose px-5 py-2.5 text-sm font-bold text-dashBg transition hover:bg-rose/80 disabled:opacity-60"
          >
            <Send className="size-4" aria-hidden />
            ارسال تیکت
          </button>
        </form>

        {/* فهرست تیکت‌ها */}
        <section>
          <h2 className="text-base font-bold">تیکت‌های من</h2>
          <div className="mt-4">
            {tickets.length === 0 ? (
              <EmptyState text="هنوز تیکتی ثبت نکرده‌اید." />
            ) : (
              <DataTable columns={["موضوع", "وضعیت", "ایجاد", "آخرین به‌روزرسانی", ""]}>
                {tickets.map((t) => (
                  <tr key={t.id} className="cursor-pointer transition hover:bg-dashSurface2" onClick={() => openTicket(t.id)}>
                    <td className="px-4 py-3 font-semibold">{t.subject}</td>
                    <td className="px-4 py-3"><StatusChip status={t.status} /></td>
                    <td className="px-4 py-3 text-xs text-dashMuted">
                      {new Date(t.created_at).toLocaleDateString("fa-IR")}
                    </td>
                    <td className="px-4 py-3 text-xs text-dashMuted">
                      {new Date(t.updated_at).toLocaleDateString("fa-IR")}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-rose">مشاهده ←</td>
                  </tr>
                ))}
              </DataTable>
            )}
          </div>
        </section>

        {/* گفت‌وگوی تیکت انتخاب‌شده */}
        {selected ? (
          <section className="rounded-xl border border-dashLine bg-dashSurface p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold">{selected.subject}</h2>
              <StatusChip status={selected.status} />
            </div>
            <div className="mt-4 space-y-3">
              {selected.messages.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-6 ${
                    m.author_role === "USER"
                      ? "ms-auto bg-dashAccent/12 text-dashInk"
                      : "bg-dashSurface2 text-dashInk"
                  }`}
                >
                  <p className={`mb-1 text-[10px] font-bold ${m.author_role === "USER" ? "text-rose" : "text-sky"}`}>
                    {m.author_role === "USER" ? "شما" : "پشتیبانی"} — {m.author_label}
                  </p>
                  <p className="whitespace-pre-wrap">{m.body_text}</p>
                  <p className="mt-1 text-[10px] text-dashMuted">
                    {new Date(m.created_at).toLocaleString("fa-IR")}
                  </p>
                </div>
              ))}
            </div>
            {selected.status !== "CLOSED" ? (
              <div className="mt-4 flex gap-2 border-t border-dashLine pt-4">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="پاسخ خود را بنویسید…"
                  className="min-w-0 flex-1 rounded-lg border border-dashLine bg-dashSurface2 text-dashInk px-3.5 py-2.5 text-sm outline-none focus:border-lavender"
                />
                <button
                  type="button"
                  onClick={() => void sendReply()}
                  disabled={busy || !reply.trim()}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg bg-rose px-4 py-2.5 text-sm font-bold text-dashBg disabled:opacity-50"
                >
                  <Send className="size-4" aria-hidden /> ارسال
                </button>
              </div>
            ) : (
              <p className="mt-4 border-t border-dashLine pt-4 text-xs text-dashMuted">این تیکت بسته شده است.</p>
            )}
          </section>
        ) : null}
      </div>
    </DashboardShell>
  );
}

export default function TicketsPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-dashMuted">در حال بارگذاری…</p>}>
      <TicketsBody />
    </Suspense>
  );
}
