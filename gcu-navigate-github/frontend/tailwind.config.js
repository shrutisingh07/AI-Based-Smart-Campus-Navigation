/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        gcu: {
          maroon: "#581327",
          maroonDark: "#3F0C1B",
          maroonLight: "#7A1E38",
          amber: "#E88224",
          amberLight: "#F59E0B",
          cream: "#FAF9F7",
          sand: "#F3EFEA",
        },
      },
      fontFamily: {
        sans: ["'Plus Jakarta Sans'", "Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
