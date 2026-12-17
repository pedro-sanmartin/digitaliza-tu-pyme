import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'
import { HttpError, sendProblem, type FieldError } from '../http/problem.js'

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
export function errorHandler(): ErrorRequestHandler {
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
      if (err.status >= 500) res.err = err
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
    sendProblem(req, res, 500, { detail: 'Ocurrió un error inesperado. Intenta nuevamente.' })
  }
}
