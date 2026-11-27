/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        midnight: {
          950: 'rgb(var(--mv-midnight-950) / <alpha-value>)',
          900: 'rgb(var(--mv-midnight-900) / <alpha-value>)',
          850: 'rgb(var(--mv-midnight-850) / <alpha-value>)',
          800: 'rgb(var(--mv-midnight-800) / <alpha-value>)',
          700: 'rgb(var(--mv-midnight-700) / <alpha-value>)',
          600: 'rgb(var(--mv-midnight-600) / <alpha-value>)',
          500: 'rgb(var(--mv-midnight-500) / <alpha-value>)',
        },
        vault: {
          violet: 'rgb(var(--mv-vault-violet) / <alpha-value>)',
          violetLight: 'rgb(var(--mv-vault-violet-light) / <alpha-value>)',
          electric: 'rgb(var(--mv-vault-electric) / <alpha-value>)',
          electricLight: 'rgb(var(--mv-vault-electric-light) / <alpha-value>)',
          emerald: 'rgb(var(--mv-vault-emerald) / <alpha-value>)',
          amber: 'rgb(var(--mv-vault-amber) / <alpha-value>)',
          rose: 'rgb(var(--mv-vault-rose) / <alpha-value>)',
        },
        slate: {
          50: 'rgb(var(--mv-slate-50) / <alpha-value>)',
          100: 'rgb(var(--mv-slate-100) / <alpha-value>)',
          200: 'rgb(var(--mv-slate-200) / <alpha-value>)',
          300: 'rgb(var(--mv-slate-300) / <alpha-value>)',
          400: 'rgb(var(--mv-slate-400) / <alpha-value>)',
          500: 'rgb(var(--mv-slate-500) / <alpha-value>)',
          600: 'rgb(var(--mv-slate-600) / <alpha-value>)',
          700: 'rgb(var(--mv-slate-700) / <alpha-value>)',
          800: 'rgb(var(--mv-slate-800) / <alpha-value>)',
          900: 'rgb(var(--mv-slate-900) / <alpha-value>)',
          950: 'rgb(var(--mv-slate-950) / <alpha-value>)',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace']
      }
    },
  },
  plugins: [],
}
