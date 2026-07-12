/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'bg-main': '#FAF5EF',
        'bg-card': '#FFFFFF',
        'primary': '#24C865',
        'primary-dark': '#1EA957',
        'text-main': '#2F3A4F',
        'border-dark': '#283247',
        'blue-soft': '#BFE3EE',
        'pink-soft': '#FFB8B2',
        'yellow-soft': '#FFE8A3',
        'green-soft': '#CDEDE5',
        'purple-soft': '#E8D5F2',
      },
      borderRadius: {
        'card': '18px',
        'card-lg': '28px',
      },
      boxShadow: {
        'card': '4px 5px 0px #283247',
        'card-hover': '6px 7px 0px #283247',
      },
      fontFamily: {
        'display': ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [
    function({ addUtilities }) {
      addUtilities({
        '.scrollbar-hide': {
          '-ms-overflow-style': 'none',
          'scrollbar-width': 'none',
          '&::-webkit-scrollbar': {
            display: 'none'
          }
        }
      })
    }
  ],
}
