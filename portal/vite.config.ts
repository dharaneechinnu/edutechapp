import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The certificate verify portal: a public static site. In development it reaches the API through this proxy.
const api = process.env.API_PROXY ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react()],
  server: { port: 5174, proxy: { '/api': api, '/media': api } },
  preview: { port: 5174 },
})
