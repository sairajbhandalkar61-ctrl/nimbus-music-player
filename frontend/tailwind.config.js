/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        nimbus: {
          bg: "#000000",
          obsidian: "#08080a",
          surface: "rgba(18, 18, 22, 0.65)",
          card: "rgba(24, 24, 30, 0.6)",
          border: "rgba(255, 255, 255, 0.08)",
          hover: "rgba(255, 255, 255, 0.05)",
          text: "#f4f4f5",
          muted: "#94949e",
          accent: "#1DB954",
          phoenix: "#028ac4",
          teal: "#02c9d3",
          rose: "#fa405e",
          crimson: "#CB0447",
          glow: "#b86be8",
          amber: "#f59e0b",
          cyan: "#06b6d4"
        }
      },
      fontFamily: {
        urban: ['"Urbanist"', '"DM Sans"', 'system-ui', 'sans-serif'],
        raleway: ['"Raleway"', '"Urbanist"', 'system-ui', 'sans-serif'],
        geometric: ['"Jost"', '"Urbanist"', 'sans-serif'],
        display: ['"Urbanist"', '"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"Urbanist"', '"DM Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace']
      },
      animation: {
        'spin-slow': 'spin 22s linear infinite',
        'pulse-subtle': 'pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      }
    },
  },
  plugins: [],
}
