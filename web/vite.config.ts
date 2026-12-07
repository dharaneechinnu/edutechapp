import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The learner web app. In development it reaches the Django API through this proxy,
// so the browser only ever talks to one origin (no CORS, media URLs just work).
const api = process.env.API_PROXY ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react()],
  server: { port: 5175, proxy: { '/api': api, '/media': api } },
  preview: { port: 5175 },
})
