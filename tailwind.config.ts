import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

export default {
  content: ["./app/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "var(--paper)",
        tint: "var(--tint)",
        ink: "var(--ink)",
        ash: "var(--ash)",
        seam: "var(--seam)",
        accent: "var(--accent)",
        signal: "#ff1f3d",
        /** Signal red dark enough to carry small white text (4.9:1). */
        "signal-deep": "#e0102c",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.23, 1, 0.32, 1)",
      },
    },
  },
  plugins: [
    // Hero only: portrait beside the text instead of above it. `BESIDE_TEXT`
    // in lib/pins/portrait.ts must say the same.
    plugin(({ addVariant }) => addVariant("side", "@media (orientation: landscape) and (min-width: 700px)")),
  ],
} satisfies Config;
