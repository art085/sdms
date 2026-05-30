/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        critical: '#EF4444',
        warning:  '#F97316',
        stable:   '#22C55E',
        surplus:  '#16A34A',
      },
    },
  },
  plugins: [],
}
