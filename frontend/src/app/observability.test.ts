import { createApp } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { initSentry, scrubBrowserEvent, type SentryBrowserOptions } from './observability'

/** Una sola app de Vue para todo el archivo (la regla one-component-per-file cuenta cada `createApp({})`). */
const app = createApp({})

describe('Sentry del navegador (spec 5B-1, criterio 3)', () => {
  it('sin DSN no descarga el SDK', async () => {
    const load = vi.fn()
    expect(await initSentry(app, { MODE: 'production', VITE_SENTRY_DSN: '  ' }, load)).toBe(false)
    expect(load).not.toHaveBeenCalled()
  })

  it('con DSN lo inicia sin datos personales, sin trazas y con release del commit', async () => {
    let options: SentryBrowserOptions | undefined
    const active = await initSentry(
      app,
      { MODE: 'production', VITE_SENTRY_DSN: 'https://clave@o1.ingest.sentry.io/2', VITE_VERCEL_GIT_COMMIT_SHA: 'abc123' },
      async () => ({ init: (received) => void (options = received) }),
    )
    expect(active).toBe(true)
    expect(options).toMatchObject({
      app,
      dsn: 'https://clave@o1.ingest.sentry.io/2',
      environment: 'production',
      release: 'abc123',
      sendDefaultPii: false,
      tracesSampleRate: 0,
    })
  })

  it('el evento sale sin usuario, cookies, cabeceras ni query', () => {
    const event = scrubBrowserEvent({
      message: 'x',
      user: { email: 'maria@donarosa.example' },
      request: { url: 'https://demo.example/pago/retorno?token_ws=secreto#x', cookies: { a: '1' }, headers: { Referer: 'r' } },
    })
    expect(event).toEqual({ message: 'x', request: { url: 'https://demo.example/pago/retorno' } })
  })
})
