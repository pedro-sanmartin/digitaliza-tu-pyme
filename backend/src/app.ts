import express, { Router, type Express } from 'express'
import type { Logger } from 'pino'
import type { Env } from './config/env.js'
import { healthRouter } from './modules/health/health.routes.js'
import type { DatabasePing } from './modules/health/health.service.js'
import { correlationId } from './shared/middleware/correlation-id.js'
import { errorHandler, notFound } from './shared/middleware/errors.js'
import { requestLogger } from './shared/middleware/request-logger.js'
import { baseRateLimit, corsFor, securityHeaders, type RateLimitOptions } from './shared/middleware/security.js'
import { docsRouter } from './shared/openapi/docs-router.js'

export interface AppDeps {
  env: Pick<Env, 'NODE_ENV' | 'TRUST_PROXY' | 'CORS_ORIGIN'>
  logger: Logger
  /** Consulta mínima a la BD para `/health/ready` (en producción, `SELECT 1` con Prisma). */
  pingDatabase: DatabasePing
  rateLimit?: RateLimitOptions
  /** Solo pruebas: monta rutas en `/api/v1` antes del 404. */
  mountApiRoutes?: (api: Router) => void
}

/** Arma la aplicación sin escuchar un puerto (testeable con Supertest). Orden de la spec 0B-1, alcance 6. */
export function createApp(deps: AppDeps): Express {
  const { env, logger } = deps
  const app = express()

  app.disable('x-powered-by')
  app.set('trust proxy', env.TRUST_PROXY)
  app.set('query parser', 'simple')

  app.use(correlationId())
  app.use(requestLogger(logger))
  app.use(securityHeaders())
  const cors = corsFor(env.CORS_ORIGIN)
  if (cors) app.use(cors)
  app.use(express.json({ limit: '1mb' }))
  app.use(baseRateLimit(deps.rateLimit))

  app.use('/health', healthRouter(deps.pingDatabase))

  const api = Router()
  if (env.NODE_ENV === 'development') api.use('/docs', docsRouter())
  deps.mountApiRoutes?.(api)
  app.use('/api/v1', api)

  app.use(notFound())
  app.use(errorHandler())
  return app
}
