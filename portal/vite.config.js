import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// CLIENT_PORTAL_URL in backend/.env points at port 3000. The proxy makes CORS settings unnecessary in development.
export default defineConfig({ plugins: [react()], server: { port: 3000, proxy: { '/api': process.env.API_TARGET || 'http://localhost:8000' } } })
