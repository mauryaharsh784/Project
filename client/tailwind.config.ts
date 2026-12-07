import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        abyss: "#050B1F",
        navy: { 900: "#081027", 800: "#0B1735", 700: "#112250" },
        electric: { DEFAULT: "#2F6BFF", soft: "#5C8DFF" },
        cyan: { glow: "#22D3EE" },
        ink: { DEFAULT: "#E8EFFF", muted: "#9FB0D6", faint: "#6B7DA6" },
        danger: "#FF6B88",
        ok: "#34D399",
      },
      fontFamily: {
        display: ['"Sora Variable"', "system-ui", "sans-serif"],
        sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(34,211,238,.25), 0 10px 40px -10px rgba(47,107,255,.55)",
        glass: "0 1px 0 0 rgba(255,255,255,.06) inset, 0 20px 50px -25px rgba(0,0,0,.8)",
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg,#2F6BFF 0%,#22D3EE 100%)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: { shimmer: "shimmer 1.6s infinite" },
    },
  },
  plugins: [],
} satisfies Config;
