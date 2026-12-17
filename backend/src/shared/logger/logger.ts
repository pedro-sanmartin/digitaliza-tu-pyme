import { pino, type DestinationStream, type Logger } from 'pino'

/**
 * Rutas que nunca deben aparecer en los logs (.cursorrules §7; spec 0B-1, criterio 9).
 * Los cuerpos de petición no se registran; estas rutas cubren cabeceras y objetos que se registren a mano.
 */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'headers.authorization',
  'headers.cookie',
  'password',
  'passwordHash',
  'passwordConfirmation',
  'currentPassword',
  'newPassword',
  '*.password',
  '*.passwordHash',
  '*.passwordConfirmation',
  '*.currentPassword',
  '*.newPassword',
  'token',
  'refreshToken',
  '*.token',
  '*.refreshToken',
] as const

export function createLogger(level: string, destination?: DestinationStream): Logger {
  const options = {
    level,
    base: undefined,
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: [...REDACT_PATHS], censor: '[REDACTADO]' },
  }
  return destination ? pino(options, destination) : pino(options)
}
