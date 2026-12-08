import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "رله‌فورج | انتقال خودکار محتوای پیام‌رسان‌ها",
    template: "%s | رله‌فورج",
  },
  description:
    "رله‌فورج سامانهٔ فارسی دریافت، تفکیک و انتشار خودکار محتوای کانال‌ها در ایتا، بله، تلگرام و روبیکا است.",
  manifest: "/manifest.webmanifest",
  applicationName: "رله‌فورج",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "رله‌فورج",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1a1726",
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
