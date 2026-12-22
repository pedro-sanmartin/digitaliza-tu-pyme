import type { App } from 'vue'

/**
 * Errores del navegador hacia Sentry (STACK §7, spec 5B-1). Solo con `VITE_SENTRY_DSN`: sin él no se descarga el SDK
 * (se importa dinámicamente), así que la demo no paga su peso. Sin datos personales: `sendDefaultPii: false`, sin
 * usuario, cookies ni query de la URL (puede traer tokens de retorno de pago).
 */

export interface SentryBrowserOptions {
  app: App
  dsn: string
  environment: string
  release?: string
  sendDefaultPii: false
  tracesSampleRate: number
  beforeSend: <E extends object>(event: E) => E
}

export interface SentryBrowserSdk {
  init(options: SentryBrowserOptions): unknown
}

interface EventLike {
  user?: unknown
  request?: { url?: string; cookies?: unknown; headers?: Record<string, string>; query_string?: unknown }
}

/** Quita lo que podría identificar a una persona; la URL queda sin query ni hash. */
export function scrubBrowserEvent<E extends object>(original: E): E {
  const event = original as EventLike
  delete event.user
  if (event.request) {
    const { url } = event.request
    event.request = url ? { url: url.split(/[?#]/)[0] } : {}
  }
  return original
}

export interface SentryEnv {
  VITE_SENTRY_DSN?: string
  VITE_VERCEL_GIT_COMMIT_SHA?: string
  MODE: string
}

/** Devuelve `true` si Sentry quedó activo. */
export async function initSentry(
  app: App,
  env: SentryEnv,
  loadSdk: () => Promise<SentryBrowserSdk> = () => import('@sentry/vue'),
): Promise<boolean> {
  const dsn = env.VITE_SENTRY_DSN?.trim()
  if (!dsn) return false
  const sdk = await loadSdk()
  sdk.init({
    app,
    dsn,
    environment: env.MODE,
    ...(env.VITE_VERCEL_GIT_COMMIT_SHA && { release: env.VITE_VERCEL_GIT_COMMIT_SHA }),
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubBrowserEvent,
  })
  return true
}
