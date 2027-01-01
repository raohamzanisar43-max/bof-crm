/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { side: '#2c3e48', page: '#f5f5f5', ink: '#626773', body: '#797979', blue: '#458bc4', green: '#4fc55b', red: '#d57171', amber: '#e2ab3b' },
      fontFamily: { sans: ['"Noto Sans"', 'sans-serif'] },
    },
  },
  plugins: [],
}
