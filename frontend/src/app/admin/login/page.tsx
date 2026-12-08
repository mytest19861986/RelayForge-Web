"use client";

/**
 * ورود اپراتور / سوپرادمین (P2-NEXT-002).
 * POST /api/v1/operator/login با توکن؛ نشست فقط کوکی HttpOnly سرور.
 * بدون localStorage/sessionStorage.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Eye, EyeOff, KeyRound } from "lucide-react";
import { ApiError, operatorLogin } from "@/lib/api";

export default function AdminLoginPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await operatorLogin(token.trim());
      router.push("/admin");
    } catch (e2) {
      setErr(
        e2 instanceof ApiError
          ? e2.message
          : "ورود ناموفق بود؛ اتصال و توکن اپراتور را بررسی کنید.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-dashBg px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-dashDark text-dashOnDark shadow-lg">
            <ShieldCheck className="size-7 text-dashAccent" aria-hidden />
          </span>
          <h1 className="mt-4 text-lg font-bold">ورود اپراتور رله‌فورج</h1>
          <p className="mt-1 text-xs text-dashMuted">
            دسترسی اپراتور با توکن اختصاصی انجام می‌شود؛ نشست روی سرور امن نگه داشته می‌شود.
          </p>
        </div>

        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-dashLine bg-dashSurface p-6 shadow-[0_8px_30px_rgba(22,23,48,0.06)]"
        >
          {err ? (
            <p className="rounded-lg bg-dashAccentSoft px-3 py-2 text-xs font-semibold text-dashAccentStrong">{err}</p>
          ) : null}

          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold">توکن اپراتور</span>
            <span className="flex items-stretch gap-2">
              <span className="flex w-11 shrink-0 items-center justify-center rounded-lg border border-dashLine bg-dashSurface2 text-dashMuted">
                <KeyRound className="size-4" aria-hidden />
              </span>
              <input
                value={token}
                onChange={(e) => setToken(e.target.value)}
                type={show ? "text" : "password"}
                required
                autoFocus
                autoComplete="current-password"
                placeholder="توکن اختصاصی اپراتور"
                className="min-w-0 flex-1 rounded-lg border border-dashLine bg-dashBg px-3 py-2.5 text-sm outline-none focus:border-dashAccent"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-pressed={show}
                className="flex items-center rounded-lg border border-dashLine bg-white px-3 text-xs text-dashMuted"
              >
                {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </button>
            </span>
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-dashAccent px-4 py-2.5 text-sm font-bold text-white transition hover:bg-dashAccentStrong disabled:opacity-60"
          >
            {busy ? "در حال بررسی…" : "ورود به پنل اپراتور"}
          </button>

          <p className="text-center text-[11px] leading-5 text-dashMuted">
            نشست اپراتور فقط با کوکی HttpOnly برقرار می‌ماند و پس از یک ساعت به‌صورت خودکار منقضی می‌شود.
          </p>
        </form>
      </div>
    </main>
  );
}
