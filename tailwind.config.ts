import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        admin: ["var(--admin-sans)", "system-ui", "sans-serif"],
        "admin-serif": ["var(--admin-serif)", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
