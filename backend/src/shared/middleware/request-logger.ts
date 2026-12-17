import type { RequestHandler } from 'express'
import type { Logger } from 'pino'
import { pinoHttp } from 'pino-http'
import '../http/request-context.js'

/**
 * Log de cada petición con el correlation ID. No registra cuerpos; las cabeceras sensibles
 * se redactan en el logger base (REDACT_PATHS).
 */
export function requestLogger(logger: Logger): RequestHandler {
  return pinoHttp({
    logger,
    genReqId: (req) => req.correlationId,
    customProps: (req) => ({ correlationId: req.correlationId }),
    // 503 = dependencia caída (esperable, p. ej. /health/ready): warn. Otros 5xx y errores reales: error.
    customLogLevel: (_req, res, err) => {
      if (res.statusCode === 503 && !res.err) return 'warn'
      return err || res.err || res.statusCode >= 500 ? 'error' : 'info'
    },
    // pino-http inventa un Error con stack para cualquier 5xx; solo se registra `err` si hubo uno real.
    customErrorObject: (_req, res, _error, val: Record<string, unknown>) => {
      if (res.err) return val
      const { err: _synthetic, ...rest } = val
      return rest
    },
    serializers: {
      req: (req: { method: string; url: string }) => ({ method: req.method, url: req.url }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
  })
}
