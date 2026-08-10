import type { Config } from "tailwindcss";

/**
 * Design tokens from design_handoff_bros/README.md.
 *
 * The handoff specifies a fixed 1440px canvas; we keep its palette, type scale
 * and rules but express the layout fluidly so the site works on a phone.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        blue: {
          DEFAULT: "#1E3AFF",
          deep: "#0A1FB8",
          soft: "#4D6BFF",
        },
        cream: "#F7F4EC",
        paper: "#FBF8F2",
        ink: "#0A0C22",
        mute: "#4A4E6B",
        pos: "#0B8A3F",
        neg: "#C23241",
      },
      fontFamily: {
        // Georgia is a system serif on every target platform, so the display
        // face needs no webfont download.
        display: ['Georgia', '"Times New Roman"', "serif"],
        sans: ["var(--font-inter)", '"Helvetica Neue"', "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      fontSize: {
        // Display sizes are clamped so the 1440px design degrades smoothly
        // instead of overflowing narrow viewports.
        wordmark: ["clamp(64px, 12vw, 168px)", { lineHeight: "0.82", letterSpacing: "-0.06em" }],
        hero: ["clamp(44px, 7vw, 104px)", { lineHeight: "0.92", letterSpacing: "-0.045em" }],
        feature: ["clamp(34px, 5vw, 60px)", { lineHeight: "1.02", letterSpacing: "-0.035em" }],
        section: ["clamp(30px, 4.5vw, 56px)", { lineHeight: "1.05", letterSpacing: "-0.035em" }],
        stat: ["clamp(32px, 4vw, 56px)", { lineHeight: "1", letterSpacing: "-0.03em" }],
        statsm: ["clamp(28px, 3.4vw, 44px)", { lineHeight: "1", letterSpacing: "-0.03em" }],
        card: ["clamp(20px, 2.2vw, 26px)", { lineHeight: "1.12", letterSpacing: "-0.02em" }],
        deck: ["clamp(16px, 1.5vw, 19px)", { lineHeight: "1.5" }],
      },
      letterSpacing: {
        kicker: "0.22em",
        label: "0.16em",
        meta: "0.14em",
        data: "0.06em",
      },
      maxWidth: {
        page: "1440px",
      },
      keyframes: {
        pulseDot: {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.45", transform: "scale(0.82)" },
        },
      },
      animation: {
        "pulse-dot": "pulseDot 1.8s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
