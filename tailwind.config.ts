import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      boxShadow: {
        panel: "0 18px 60px rgba(15, 23, 42, 0.12)"
      },
      colors: {
        ink: "#101828",
        forge: {
          50: "#f7f4ff",
          100: "#ede7ff",
          500: "#6d5dfc",
          600: "#5847e8",
          700: "#493bc5"
        }
      }
    }
  },
  plugins: []
};

export default config;
