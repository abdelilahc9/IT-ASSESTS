/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,ts,jsx,tsx,mdx}', './components/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef5fb',
          100: '#d7e8f5',
          500: '#0b5394',
          600: '#094a82',
          700: '#073c69',
        },
      },
    },
  },
  plugins: [],
};
