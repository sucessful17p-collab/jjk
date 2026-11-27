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
          950: '#07090E',
          900: '#0D111A',
          850: '#121724',
          800: '#192032',
          700: '#232C45',
          600: '#334063',
          500: '#4A5B8A',
        },
        vault: {
          violet: '#8B5CF6',
          violetLight: '#A78BFA',
          electric: '#3B82F6',
          electricLight: '#60A5FA',
          emerald: '#10B981',
          amber: '#F59E0B',
          rose: '#F43F5E',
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
