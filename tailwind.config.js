/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        chassis: "#111317",
        bay: "#191C22",
        hairline: "#2A313D",
        ink: "#E9EDF2",
        ignition: "#FF5A1F",
        nominal: "#2EC4B6",
      },
      fontFamily: {
        sans: ['"Space Grotesk"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
