import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// API en el mismo origen (spec 0C-2, decisión 5.a; igual que el rewrite de Vercel, D-24).
// API_PROXY_TARGET (no VITE_*: no entra al bundle) permite apuntar a otra API, p. ej. la de los E2E.
const API_PROXY_TARGET = process.env.API_PROXY_TARGET ?? 'http://localhost:3000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), tailwindcss()],
  server: {
    proxy: { '/api': { target: API_PROXY_TARGET } },
  },
  // `vite preview` (Lighthouse del build, spec 5A-1) usa la misma API por el mismo origen.
  preview: {
    proxy: { '/api': { target: API_PROXY_TARGET } },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
