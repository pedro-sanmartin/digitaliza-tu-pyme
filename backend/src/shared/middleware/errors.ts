import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'
import { HttpError, sendProblem, type FieldError } from '../http/problem.js'
import type { ErrorReporter } from '../observability/error-reporter.js'

/** 404 para cualquier ruta no montada. */
export function notFound(): RequestHandler {
  return (req, res) => {
    sendProblem(req, res, 404, { detail: 'La ruta solicitada no existe.' })
  }
}

/** Errores de body-parser y otros de `http-errors` (tienen `status` y `expose`). */
interface ExposedHttpError {
  status: number
  expose: boolean
  type?: string
}

function isExposedHttpError(err: unknown): err is ExposedHttpError {
  if (typeof err !== 'object' || err === null) return false
  const candidate = err as Partial<ExposedHttpError>
  return typeof candidate.status === 'number' && candidate.status >= 400 && candidate.status < 500 && candidate.expose === true
}

const CLIENT_ERROR_DETAILS: Readonly<Record<string, string>> = {
  'entity.parse.failed': 'El cuerpo de la solicitud no es un JSON válido.',
  'entity.too.large': 'El cuerpo de la solicitud supera el máximo de 1 MB.',
  'encoding.unsupported': 'La codificación del cuerpo no está soportada.',
  'charset.unsupported': 'El juego de caracteres del cuerpo no está soportado.',
}

export function zodIssuesToFieldErrors(error: ZodError): FieldError[] {
  return error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message, code: issue.code }))
}

/**
 * Manejador final RFC 7807: nunca envía el stack al cliente. Los 5xx quedan en el log de la
 * petición (pino-http) con el mismo correlationId que la respuesta.
 */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi
const NUMERIC_SEGMENT = /\/\d+(?=\/|$)/g

/**
 * `report` (Sentry, spec 5B-1) recibe solo los errores 500: los 4xx son respuestas esperadas. La ruta va sin query
 * y con los ids reemplazados, para agrupar los errores y no enviar identificadores.
 */
export function errorHandler(report?: ErrorReporter): ErrorRequestHandler {
  const reportServerError = (error: Error, req: Parameters<ErrorRequestHandler>[1]): void => {
    if (!report) return
    const route = (req.originalUrl.split('?')[0] ?? '').replace(UUID, ':id').replace(NUMERIC_SEGMENT, '/:n')
    report(error, { method: req.method, route, ...(req.correlationId && { requestId: req.correlationId }) })
  }
  return (err: unknown, req, res, next) => {
    if (res.headersSent) {
      next(err)
      return
    }
    if (err instanceof ZodError) {
      sendProblem(req, res, 422, { detail: 'Revisa los campos marcados.', errors: zodIssuesToFieldErrors(err) })
      return
    }
    if (err instanceof HttpError) {
      if (err.status >= 500) {
        res.err = err
        reportServerError(err, req)
      }
      if (err.headers) res.set(err.headers)
      sendProblem(req, res, err.status, {
        ...(err.detail !== undefined && { detail: err.detail }),
        ...(err.errors !== undefined && { errors: err.errors }),
      })
      return
    }
    if (isExposedHttpError(err)) {
      const detail = (err.type && CLIENT_ERROR_DETAILS[err.type]) ?? 'La solicitud no se pudo procesar.'
      sendProblem(req, res, err.status, { detail })
      return
    }
    res.err = err instanceof Error ? err : new Error(String(err))
    reportServerError(res.err, req)
    sendProblem(req, res, 500, { detail: 'Ocurrió un error inesperado. Intenta nuevamente.' })
  }
}
