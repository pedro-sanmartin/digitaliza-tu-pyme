import { describe, expect, it } from 'vitest'
import { captureLogger } from '../helpers.js'

describe('logger: redacción (criterio 9)', () => {
  it('oculta cabeceras de autenticación y cookies', () => {
    const { logger, raw } = captureLogger()
    logger.info({
      req: { headers: { authorization: 'Bearer tok-123', cookie: 'sid=abc' } },
      res: { headers: { 'set-cookie': 'sid=abc' } },
    })
    expect(raw()).not.toMatch(/tok-123|sid=abc/)
    expect(raw()).toContain('[REDACTADO]')
  })

  it('oculta contraseñas y tokens en objetos registrados', () => {
    const { logger, raw } = captureLogger()
    logger.info({ password: 'Clave-1', user: { password: 'Clave-2', passwordHash: '$2b$hash' }, refreshToken: 'rt-1' })
    expect(raw()).not.toMatch(/Clave-1|Clave-2|\$2b\$hash|rt-1/)
  })

  it('mantiene los campos no sensibles', () => {
    const { logger, lines } = captureLogger()
    logger.info({ correlationId: 'abc12345', email: 'a@b.cl' }, 'hola')
    expect(lines()[0]).toMatchObject({ correlationId: 'abc12345', msg: 'hola' })
  })
})
