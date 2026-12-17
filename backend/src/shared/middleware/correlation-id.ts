import { randomUUID } from 'node:crypto'
import type { RequestHandler } from 'express'
import '../http/request-context.js'

export const CORRELATION_HEADER = 'x-correlation-id'

/** Se acepta el ID de entrada solo si es corto y seguro de registrar (evita inyección en logs). */
const VALID_ID = /^[A-Za-z0-9._-]{8,128}$/

export function isValidCorrelationId(value: unknown): value is string {
  return typeof value === 'string' && VALID_ID.test(value)
}

export function correlationId(): RequestHandler {
  return (req, res, next) => {
    const incoming = req.get(CORRELATION_HEADER)
    const id = isValidCorrelationId(incoming) ? incoming : randomUUID()
    req.correlationId = id
    res.setHeader(CORRELATION_HEADER, id)
    next()
  }
}
