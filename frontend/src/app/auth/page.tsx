"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { ApiError, login, register, type SessionInfo } from "@/lib/api";

type Mode = "login" | "register";

function AuthCard() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "register" ? "register" : "login");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [okMessage, setOkMessage] = useState("");

  async function onLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError("");
    setOkMessage("");
    setBusy(true);
    try {
      const session: SessionInfo = await login({
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? ""),
        tenant_slug: String(form.get("tenant_slug") ?? ""),
      });
      // نشست در کوکی HttpOnly سرور قرار می‌گیرد؛ چیزی در مرورگر ذخیره نمی‌شود.
      router.push(`/dashboard?ws=${session.default_workspace_id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "ورود ناموفق بود؛ اتصال را بررسی کنید.");
    } finally {
      setBusy(false);
    }
  }

  async function onRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError("");
    setOkMessage("");
    setBusy(true);
    try {
      await register({
        slug: String(form.get("slug") ?? ""),
        display_name: String(form.get("display_name") ?? ""),
        owner_email: String(form.get("owner_email") ?? ""),
        owner_password: String(form.get("owner_password") ?? ""),
        owner_display_name: String(form.get("owner_display_name") ?? ""),
      });
      setOkMessage("حساب کاربری ساخته شد؛ اکنون وارد شوید.");
      setMode("login");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "ثبت‌نام ناموفق بود؛ مقادیر را بررسی کنید.");
    } finally {
      setBusy(false);
    }
  }

  const toggle = (next: Mode) => {
    setMode(next);
    setError("");
    setOkMessage("");
  };

  return (
    <div className="w-full max-w-[420px] rounded-tile border border-hairline bg-white shadow-lifted">
      <div className="border-b border-hairline px-6 pt-6">
        <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-xs text-muted hover:text-turquoise" aria-label="بازگشت به صفحهٔ اصلی">
          <ArrowRight aria-hidden className="size-3.5" />
          بازگشت به صفحهٔ اصلی
        </Link>
        <h1 className="text-lg font-bold">
          {mode === "login" ? "ورود به حساب کاربری" : "ساخت حساب کاربری رله‌فورج"}
        </h1>
        <p className="mt-1.5 text-[13px] leading-6 text-muted">
          {mode === "login"
            ? "برای استفاده از پنل، اطلاعات حساب خود را وارد کنید."
            : "چند لحظه وقت بگذارید؛ بعد از این فقط انتقال محتوا را تماشا کنید."}
        </p>
      </div>

      <div className="flex gap-2 px-6 pt-5" role="tablist" aria-label="انتخاب حالت">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          onClick={() => toggle("login")}
          className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition ${
            mode === "login"
              ? "border-turquoise/50 bg-turquoise-soft text-turquoise-dark"
              : "border-hairline bg-paper text-muted hover:border-turquoise/30"
          }`}
        >
          ورود
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          onClick={() => toggle("register")}
          className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition ${
            mode === "register"
              ? "border-turquoise/50 bg-turquoise-soft text-turquoise-dark"
              : "border-hairline bg-paper text-muted hover:border-turquoise/30"
          }`}
        >
          ثبت‌نام
        </button>
      </div>

      {okMessage && (
        <p className="mx-6 mt-4 rounded-lg border border-turquoise/30 bg-turquoise-soft px-3.5 py-2.5 text-[13px] leading-6 text-turquoise-dark" role="status">
          {okMessage}
        </p>
      )}
      {error && (
        <p className="mx-6 mt-4 rounded-lg border border-accentCrimson/25 bg-accentCrimson-soft px-3.5 py-2.5 text-[13px] leading-6 text-accentCrimson" role="alert">
          {error}
        </p>
      )}

      {mode === "login" ? (
        <form className="space-y-4 px-6 py-5" onSubmit={onLogin} noValidate={false}>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium">ایمیل</span>
            <input
              name="email"
              type="email"
              dir="ltr"
              required
              autoComplete="username"
              className="w-full rounded-lg border border-hairline-strong bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-turquoise focus:ring-2 focus:ring-turquoise/20"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium">نام حساب کاربری</span>
            <input
              name="tenant_slug"
              dir="ltr"
              required
              className="w-full rounded-lg border border-hairline-strong bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-turquoise focus:ring-2 focus:ring-turquoise/20"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium">رمز عبور</span>
            <span className="flex items-stretch gap-2">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                className="w-full rounded-lg border border-hairline-strong bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-turquoise focus:ring-2 focus:ring-turquoise/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-pressed={showPassword}
                className="flex items-center gap-1 rounded-lg border border-hairline bg-white px-3 text-xs text-muted"
              >
                {showPassword ? <EyeOff aria-hidden className="size-3.5" /> : <Eye aria-hidden className="size-3.5" />}
                {showPassword ? "پنهان" : "نمایش"}
              </button>
            </span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-turquoise px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-turquoise-dark disabled:opacity-60"
          >
            {busy ? "در حال بررسی…" : "ورود"}
          </button>
          <p className="text-center text-xs text-muted">
            حساب کاربری ندارید؟{" "}
            <button type="button" className="font-medium text-turquoise-dark underline underline-offset-4" onClick={() => toggle("register")}>
              ثبت‌نام کنید
            </button>
          </p>
        </form>
      ) : (
        <form className="space-y-4 px-6 py-5" onSubmit={onRegister}>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium">نام و نام خانوادگی</span>
            <input
              name="owner_display_name"
              required
              placeholder="مثلاً: سارا محمدی"
              className="w-full rounded-lg border border-hairline-strong bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-turquoise focus:ring-2 focus:ring-turquoise/20"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium">ایمیل</span>
            <input
              name="owner_email"
              type="email"
              dir="ltr"
              required
              autoComplete="email"
              placeholder="you@example.ir"
              className="w-full rounded-lg border border-hairline-strong bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-turquoise focus:ring-2 focus:ring-turquoise/20"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium">نام حساب کاربری</span>
            <input
              name="slug"
              dir="ltr"
              required
              placeholder="مثلاً: sara"
              className="w-full rounded-lg border border-hairline-strong bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-turquoise focus:ring-2 focus:ring-turquoise/20"
            />
            <span className="mt-1 block text-[11px] leading-5 text-muted">
              یک شناسهٔ یکتای ساده با حروف انگلیسی؛ برای ورود و آدرس پنل شما.
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium">نام نمایشی حساب</span>
            <input
              name="display_name"
              required
              placeholder="مثلاً: حساب سارا"
              className="w-full rounded-lg border border-hairline-strong bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-turquoise focus:ring-2 focus:ring-turquoise/20"
            />
            <span className="mt-1 block text-[11px] leading-5 text-muted">
              فقط برای نمایش در پنل؛ می‌توانید همان نام خودتان را بگذارید.
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium">رمز عبور</span>
            <span className="flex items-stretch gap-2">
              <input
                name="owner_password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                className="w-full rounded-lg border border-hairline-strong bg-paper px-3.5 py-2.5 text-sm outline-none focus:border-turquoise focus:ring-2 focus:ring-turquoise/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-pressed={showPassword}
                className="flex items-center gap-1 rounded-lg border border-hairline bg-white px-3 text-xs text-muted"
              >
                {showPassword ? <EyeOff aria-hidden className="size-3.5" /> : <Eye aria-hidden className="size-3.5" />}
                {showPassword ? "پنهان" : "نمایش"}
              </button>
            </span>
            <span className="mt-1 block text-[11px] leading-5 text-muted">
              حداقل ۸ نویسه؛ ترکیب حرف و عدد امن‌تر است.
            </span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-turquoise px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-turquoise-dark disabled:opacity-60"
          >
            {busy ? "در حال ساخت حساب…" : "ساخت حساب کاربری"}
          </button>
          <p className="text-center text-xs text-muted">
            قبلاً حساب ساخته‌اید؟{" "}
            <button type="button" className="font-medium text-turquoise-dark underline underline-offset-4" onClick={() => toggle("login")}>
              وارد شوید
            </button>
          </p>
        </form>
      )}
    </div>
  );
}

export default function AuthPage() {
  return (
    <main className="flex min-h-dvh flex-col bg-paper">
      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <Suspense fallback={<p className="text-sm text-muted">در حال آماده‌سازی فرم…</p>}>
          <AuthCard />
        </Suspense>
      </div>
    </main>
  );
}
