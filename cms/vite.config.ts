import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the CMS calls the Django API through this proxy, so no CORS setup is needed.
const api = process.env.API_PROXY ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': api, '/media': api, '/admin': api, '/static': api },
  },
})
