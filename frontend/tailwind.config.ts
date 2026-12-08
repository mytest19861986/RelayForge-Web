import type { Config } from "tailwindcss";

/**
 * RelayForge — Editorial Persian identity (T-023/P2-NEXT-001).
 * Ivory paper + deep turquoise + fine hairlines. No AI-gradient clichés.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#f6f4ef",
        surface: "#ffffff",
        ink: "#161b19",
        muted: "#5b635c",
        hairline: "#e3ddd2",
        hairlineStrong: "#d2c9b8",
        turquoise: {
          DEFAULT: "#0b6b5e",
          dark: "#08463d",
          soft: "#e4efec",
        },
        accentBlue: "#2f5d8f",
        accentBlueSoft: "#e9eef5",
        accentAmber: "#b45309",
        accentAmberSoft: "#fdf2e0",
        accentCrimson: "#b03a2e",
        accentCrimsonSoft: "#f8e7e4",
        /* پالت داشبورد P2-NEXT-004 — تم تاریک پاستلی مطابق مرجع source-cast.ir/dashboard */
        dashBg: "#0f0d14",
        dashBgSoft: "#14121c",
        dashSurface: "#1a1726",
        dashSurface2: "#211e30",
        dashSurfaceHover: "#2a2640",
        dashInk: "#f0ebff",
        dashMuted: "#9b94b0",
        dashLine: "rgba(240, 235, 255, 0.07)",
        dashLineStrong: "rgba(240, 235, 255, 0.12)",
        dashDark: "#1a1726",
        dashDark2: "#242036",
        dashOnDark: "#f0ebff",
        dashOnDarkMuted: "#9b94b0",
        dashAccent: "#ff6b6b",
        dashAccentStrong: "#ff5252",
        dashAccentSoft: "#ffecec",
        dashOk: "#10b981",
        dashWarn: "#f59e0b",
        dashInfo: "#2f5d8f",
        /* پاستل‌های مرجع */
        lavender: "#c4b5fd",
        violet: "#a78bfa",
        mint: "#6ee7b7",
        lemon: "#fde68a",
        gold: "#c9a56a",
        pinkPastel: "#f9a8d4",
        rose: "#fda4af",
        peach: "#fdba74",
        sky: "#7dd3fc",
      },
      fontFamily: {
        vazir: ["Vazirmatn", "Segoe UI", "Tahoma", "sans-serif"],
      },
      borderRadius: {
        card: "15px",
        tile: "20px",
      },
      boxShadow: {
        soft: "0 1px 2px rgba(22,27,25,0.05), 0 6px 20px rgba(22,27,25,0.05)",
        lifted: "0 2px 6px rgba(22,27,25,0.06), 0 18px 48px rgba(22,27,25,0.11)",
      },
      screens: {
        xs: "420px",
      },
    },
  },
  plugins: [],
};

export default config;
