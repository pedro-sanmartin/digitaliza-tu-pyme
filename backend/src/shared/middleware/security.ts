import cors from 'cors'
import type { RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import { sendProblem } from '../http/problem.js'

/** Cabeceras de seguridad para una API JSON: nada se ejecuta ni se embebe. */
export function securityHeaders(): RequestHandler {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    },
    crossOriginResourcePolicy: { policy: 'same-origin' },
  })
}

/** CORS solo en local, cuando el frontend corre en otro origen (en producción va por el mismo origen). */
export function corsFor(origin: string | undefined): RequestHandler | undefined {
  if (!origin) return undefined
  return cors({ origin, credentials: true, exposedHeaders: ['x-correlation-id'] })
}

export interface RateLimitOptions {
  windowMs: number
  limit: number
}

/** Límite base por IP (300 / 15 min); los límites estrictos de auth llegan en 0C-1. */
export const DEFAULT_RATE_LIMIT: RateLimitOptions = { windowMs: 15 * 60 * 1000, limit: 300 }

export function baseRateLimit(options: RateLimitOptions = DEFAULT_RATE_LIMIT): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
      sendProblem(req, res, 429, { detail: 'Hiciste demasiadas solicitudes. Intenta nuevamente en unos minutos.' })
    },
  })
}
