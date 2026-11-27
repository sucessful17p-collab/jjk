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
          950: '#090E1A',
          900: '#0E1524',
          850: '#141D30',
          800: '#1B2940',
          700: '#2B3A57',
          600: '#3D5275',
          500: '#536B92',
        },
        vault: {
          violet: '#7659D9',
          violetLight: '#BBAAFF',
          electric: '#286BCC',
          electricLight: '#8EC5FF',
          emerald: '#28B98A',
          amber: '#F2B84B',
          rose: '#F0788E',
        },
        slate: {
          50: '#F5F7FC',
          100: '#E9EEF7',
          200: '#D5DEEC',
          300: '#C1CDDE',
          400: '#A5B4C8',
          500: '#8999B1',
          600: '#71819A',
          700: '#4B5B74',
          800: '#2C394E',
          900: '#182235',
          950: '#0C1422',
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
