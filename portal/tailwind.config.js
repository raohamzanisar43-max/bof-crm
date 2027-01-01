/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  corePlugins: { preflight: false }, // index.css has its own reset
  theme: { extend: { colors: { accent: 'var(--accent)', surface: 'var(--surface)', line: 'var(--line)' } } },
  plugins: [],
}
