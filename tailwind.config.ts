import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "Plus Jakarta Sans", "Inter", "system-ui", "sans-serif"],
      },
      colors: {
        canvas: "#FFFFFF",
        surface: "#FFFFFF",
        line: "#ECEEED",
        ink: {
          900: "#0B1526",
          800: "#1B2A41",
          600: "#45576F",
          500: "#5B6B83",
          400: "#8CA0B8",
        },
        brand: {
          black: "#0B0F19",
          emerald: "#12B76A",
          mint: "#34D399",
          blue: "#2E90FA",
          indigo: "#444CE7",
          amber: "#F79009",
          rose: "#F04438",
        },
        pastel: {
          green: "#E9F9EF",
          "green-ink": "#12965C",
          amber: "#FEF4E2",
          "amber-ink": "#DC6803",
          red: "#FDECEC",
          "red-ink": "#D92D20",
          blue: "#EAF1FE",
          "blue-ink": "#175CD3",
          indigo: "#EEF0FF",
          "indigo-ink": "#444CE7",
          mint: "#E9F9EF",
          lavender: "#EEF0FF",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(16, 24, 40, 0.04), 0 10px 28px rgba(16, 24, 40, 0.05)",
        shell: "0 24px 60px rgba(11, 21, 38, 0.14)",
        pill: "0 8px 20px rgba(11, 15, 25, 0.18)",
      },
    },
  },
  plugins: [],
};

export default config;
