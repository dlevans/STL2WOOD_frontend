import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// In dev, /api is forwarded to the Python server on :8000.
// For a separate static deploy, set VITE_API_URL to the API's address at build time.
export default defineConfig({
  plugins: [react()],
  server: { port: 5290, proxy: { '/api': 'http://127.0.0.1:8000' } },
})
