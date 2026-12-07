import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "رله‌فورج | انتقال خودکار محتوای پیام‌رسان‌ها",
    template: "%s | رله‌فورج",
  },
  description:
    "رله‌فورج سامانهٔ فارسی دریافت، تفکیک و انتشار خودکار محتوای کانال‌ها در ایتا، بله، تلگرام و روبیکا است.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b6b5e",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-dvh bg-paper text-ink antialiased">
        {children}
      </body>
    </html>
  );
}
