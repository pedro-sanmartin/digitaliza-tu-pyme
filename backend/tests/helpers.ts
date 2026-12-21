import { Writable } from 'node:stream'
import type { Logger } from 'pino'
import type { AppEnv } from '../src/app.js'
import { createLogger } from '../src/shared/logger/logger.js'

export type LogLine = Record<string, unknown> & { level: number; msg?: string }

/** Logger que guarda cada línea JSON en memoria para inspeccionarla en las pruebas. */
export function captureLogger(level = 'info'): { logger: Logger; lines: () => LogLine[]; raw: () => string } {
  const chunks: string[] = []
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      chunks.push(chunk.toString('utf8'))
      callback()
    },
  })
  const logger = createLogger(level, stream)
  const raw = (): string => chunks.join('')
  const lines = (): LogLine[] =>
    raw()
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line) as LogLine)
  return { logger, lines, raw }
}

export const TEST_ACCESS_SECRET = 'test-only-access-secret-0123456789abcdef'
export const TEST_REFRESH_SECRET = 'test-only-refresh-secret-0123456789abcdef'
export const TEST_APP_ORIGIN = 'http://localhost:5173'

/** Configuración de pruebas: bcrypt con 4 rondas (solo `test` lo permite) para que sean rápidas. */
export const testEnv = (overrides: Partial<AppEnv> = {}): AppEnv => ({
  NODE_ENV: 'test',
  TRUST_PROXY: 0,
  CORS_ORIGIN: undefined,
  APP_ORIGIN: TEST_APP_ORIGIN,
  JWT_SECRET: TEST_ACCESS_SECRET,
  JWT_REFRESH_SECRET: TEST_REFRESH_SECRET,
  JWT_ACCESS_EXPIRATION: 15 * 60,
  JWT_REFRESH_EXPIRATION: 7 * 24 * 60 * 60,
  BCRYPT_ROUNDS: 4,
  API_PUBLIC_URL: undefined,
  WEBPAY_COMMERCE_CODE: undefined,
  WEBPAY_API_KEY: undefined,
  MERCADOPAGO_ACCESS_TOKEN: undefined,
  MERCADOPAGO_WEBHOOK_SECRET: undefined,
  ...overrides,
})
