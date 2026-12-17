import { Writable } from 'node:stream'
import type { Logger } from 'pino'
import type { AppDeps } from '../src/app.js'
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

export const testEnv = (overrides: Partial<AppDeps['env']> = {}): AppDeps['env'] => ({
  NODE_ENV: 'test',
  TRUST_PROXY: 0,
  CORS_ORIGIN: undefined,
  ...overrides,
})
