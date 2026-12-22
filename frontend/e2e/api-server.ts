/**
 * API real para los E2E (spec 0C-2, decisión 6.a): el backend corre en su propio puerto contra
 * una BD de prueba (`*_test`) y el frontend de pruebas la alcanza por el proxy de Vite.
 */
export const FRONTEND_PORT = 5199
export const API_PORT = 3199
/** Segundo frontend con GA4 configurado (spec 5B-1): el banner de cookies solo existe con un ID. */
export const GA_FRONTEND_PORT = 5198
export const GA_TEST_ID = 'G-E2ETEST123'

export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5433/digitalizatupyme_test?schema=public'

/** Variables del backend en E2E. Secretos solo de prueba; límites por IP desactivados (solo NODE_ENV=test). */
export const API_ENV: Record<string, string> = {
  NODE_ENV: 'test',
  PORT: String(API_PORT),
  LOG_LEVEL: 'warn',
  DATABASE_URL: E2E_DATABASE_URL,
  JWT_SECRET: 'e2e-only-access-secret-0123456789abcdef',
  JWT_REFRESH_SECRET: 'e2e-only-refresh-secret-0123456789abcdef',
  BCRYPT_ROUNDS: '4',
  APP_ORIGIN: `http://localhost:${FRONTEND_PORT}`,
  RATE_LIMIT_DISABLED: 'true',
}

/** Usuarios que crea `backend/scripts/e2e-users.ts` (uno por escenario, para correr en paralelo). */
export const E2E_PASSWORD = 'pan amasado de la casa'
export const E2E_SCENARIOS = [
  'login',
  'sesion',
  'redirect',
  'logout',
  'bloqueo',
  'refresh',
  'nav-movil',
  'nav-escritorio',
  'cuenta',
  'no-encontrado',
  'teclado',
  'capturas-1920',
  'capturas-1440',
  'capturas-390',
  'catalogo-ventas',
  'catalogo-limite',
  'reportes',
  'plan-por-vencer',
  'plan-vencido',
  'pago-renovar',
  'nps',
] as const
export type E2EScenario = (typeof E2E_SCENARIOS)[number]

export const e2eUser = (scenario: E2EScenario) => ({
  email: `e2e-${scenario}@pyme.cl`,
  name: `E2E ${scenario}`,
})

/** Cuenta de soporte (`admin_plataforma`) que crea el seed de la demo (spec 4D-1). */
export const SUPPORT_ACCOUNT = {
  email: 'soporte@digitalizatupyme.example',
  password: 'Bandeja de soporte demo 2026',
} as const

/** Cuenta de la demo "Panadería Doña Rosa" (spec 0E-1; misma que `backend/src/modules/demo/demo-data.ts`). */
export const DEMO_ACCOUNT = {
  name: 'María González',
  email: 'maria@donarosa.example',
  password: 'Marraquetas recién salidas 2026',
} as const
