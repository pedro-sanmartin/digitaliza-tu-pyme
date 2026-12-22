/**
 * Errores del servidor hacia Sentry (STACK §7, spec 5B-1). Solo existe si `SENTRY_DSN` está definido: sin él la API
 * no carga el SDK. Nunca se envían datos personales: sin `sendDefaultPii`, sin cuerpo de la petición, sin cookies
 * ni cabeceras de autorización, y sin usuario.
 */

export interface ErrorContext {
  method: string
  /** Ruta de Express (`/api/v1/products/:id`) o la URL sin query si no hay ruta. */
  route: string
  requestId?: string
}

export type ErrorReporter = (error: Error, context: ErrorContext) => void

/** Lo mínimo del SDK de Sentry que se usa (facilita las pruebas sin red). */
export interface SentrySdk {
  init(options: SentryInitOptions): unknown
  captureException(error: unknown, hint?: { tags?: Record<string, string> }): unknown
}

export interface SentryInitOptions {
  dsn: string
  environment: string
  release?: string
  sendDefaultPii: false
  tracesSampleRate: number
  beforeSend: <E extends object>(event: E) => E
}

/** Parte del evento de Sentry que puede traer datos personales. */
export interface SentryEventLike {
  request?: { headers?: Record<string, string>; cookies?: unknown; data?: unknown; query_string?: unknown }
  user?: unknown
  [key: string]: unknown
}

const SENSITIVE_HEADERS = new Set(['authorization', 'cookie', 'set-cookie', 'x-forwarded-for'])

/** Quita del evento todo lo que podría identificar a una persona o una sesión. */
export function scrubEvent<E extends object>(original: E): E {
  const event = original as SentryEventLike
  if (event.request) {
    const { headers, ...request } = event.request
    delete request.cookies
    delete request.data
    delete request.query_string
    event.request = {
      ...request,
      ...(headers && {
        headers: Object.fromEntries(Object.entries(headers).filter(([name]) => !SENSITIVE_HEADERS.has(name.toLowerCase()))),
      }),
    }
  }
  delete event.user
  return original
}

export interface SentryReporterOptions {
  dsn: string
  environment: string
  /** Commit desplegado (`RAILWAY_GIT_COMMIT_SHA`). */
  release?: string
}

export async function createSentryReporter(
  options: SentryReporterOptions,
  loadSdk: () => Promise<SentrySdk> = () => import('@sentry/node'),
): Promise<ErrorReporter> {
  const sentry = await loadSdk()
  sentry.init({
    dsn: options.dsn,
    environment: options.environment,
    ...(options.release && { release: options.release }),
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
  })
  return (error, context) => {
    sentry.captureException(error, {
      tags: { method: context.method, route: context.route, ...(context.requestId && { requestId: context.requestId }) },
    })
  }
}
