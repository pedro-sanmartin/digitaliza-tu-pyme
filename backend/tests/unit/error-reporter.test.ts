import { describe, expect, it } from 'vitest'
import {
  createSentryReporter,
  scrubEvent,
  type SentryInitOptions,
  type SentrySdk,
} from '../../src/shared/observability/error-reporter.js'

function fakeSdk() {
  const calls: { init?: SentryInitOptions; captured: { error: unknown; tags?: Record<string, string> }[] } = { captured: [] }
  const sdk: SentrySdk = {
    init: (options) => {
      calls.init = options
    },
    captureException: (error, hint) => {
      calls.captured.push({ error, tags: hint?.tags })
    },
  }
  return { sdk, calls }
}

describe('reporte de errores a Sentry (spec 5B-1, criterio 3)', () => {
  it('inicia el SDK sin datos personales, sin trazas y con release y entorno', async () => {
    const { sdk, calls } = fakeSdk()
    const report = await createSentryReporter(
      { dsn: 'https://clave@o1.ingest.sentry.io/1', environment: 'production', release: 'abc123' },
      async () => sdk,
    )
    expect(calls.init).toMatchObject({
      dsn: 'https://clave@o1.ingest.sentry.io/1',
      environment: 'production',
      release: 'abc123',
      sendDefaultPii: false,
      tracesSampleRate: 0,
    })

    report(new Error('boom'), { method: 'GET', route: '/api/v1/products/:id', requestId: 'req-1' })
    expect(calls.captured).toEqual([
      { error: new Error('boom'), tags: { method: 'GET', route: '/api/v1/products/:id', requestId: 'req-1' } },
    ])
  })

  it('sin release no lo envía', async () => {
    const { sdk, calls } = fakeSdk()
    await createSentryReporter({ dsn: 'https://clave@o1.ingest.sentry.io/1', environment: 'production' }, async () => sdk)
    expect(calls.init).not.toHaveProperty('release')
  })

  it('el evento sale sin cookies, cuerpo, query, usuario ni cabeceras de sesión', () => {
    const event = scrubEvent({
      message: 'x',
      user: { email: 'maria@donarosa.example', ip_address: '1.2.3.4' },
      request: {
        url: 'https://api/x',
        headers: { Authorization: 'Bearer t', cookie: 'refresh=1', 'X-Forwarded-For': '1.2.3.4', 'user-agent': 'UA' },
        cookies: { refresh: '1' },
        data: { password: 'secreta' },
        query_string: 'token=1',
      },
    })
    expect(event).toEqual({ message: 'x', request: { url: 'https://api/x', headers: { 'user-agent': 'UA' } } })
  })
})
