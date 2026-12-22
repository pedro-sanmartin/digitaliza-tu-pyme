import { defineConfig, devices } from '@playwright/test'
import { API_ENV, API_PORT, FRONTEND_PORT, GA_FRONTEND_PORT, GA_TEST_ID } from './e2e/api-server'

// Puertos propios para no chocar con los servidores de desarrollo (5173 / 3000) ni con otros proyectos.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // API real contra la BD de prueba (spec 0C-2, decisión 6.a).
      command: 'npx tsx src/server.ts',
      cwd: '../backend',
      env: { ...(process.env as Record<string, string>), ...API_ENV },
      url: `http://localhost:${API_PORT}/health/ready`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // --bypass-lock: Vite 8 bloquea un segundo dev server del mismo proyecto; el de pruebas es intencional y usa otro puerto.
      command: `npm run dev -- --port ${FRONTEND_PORT} --strictPort --bypass-lock`,
      env: { ...(process.env as Record<string, string>), API_PROXY_TARGET: `http://localhost:${API_PORT}` },
      url: `http://localhost:${FRONTEND_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // El mismo frontend con GA4 configurado, para probar el banner de consentimiento (spec 5B-1).
      command: `npm run dev -- --port ${GA_FRONTEND_PORT} --strictPort --bypass-lock`,
      env: {
        ...(process.env as Record<string, string>),
        API_PROXY_TARGET: `http://localhost:${API_PORT}`,
        VITE_GA_MEASUREMENT_ID: GA_TEST_ID,
      },
      url: `http://localhost:${GA_FRONTEND_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
