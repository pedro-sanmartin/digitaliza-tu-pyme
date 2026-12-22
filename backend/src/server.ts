import type { Server } from 'node:http'
import { createApp } from './app.js'
import { EnvError, loadEnv } from './config/env.js'
import { createPrisma } from './shared/db/prisma.js'
import { createCloudinaryStorage } from './shared/images/image-storage.js'
import { createLogger } from './shared/logger/logger.js'
import { createSentryReporter } from './shared/observability/error-reporter.js'

const SHUTDOWN_TIMEOUT_MS = 10_000

/** Límites sin efecto práctico, para E2E (`RATE_LIMIT_DISABLED=true`, solo con NODE_ENV=test). */
const UNLIMITED = { windowMs: 60_000, limit: 1_000_000 }
const UNLIMITED_AUTH = { register: UNLIMITED, login: UNLIMITED, refresh: UNLIMITED }

async function main(): Promise<void> {
  let env
  try {
    env = loadEnv()
  } catch (error) {
    if (error instanceof EnvError) {
      // Sin logger todavía: se informa por stderr qué variable falla, nunca su valor.
      console.error(error.message)
      process.exitCode = 1
      return
    }
    throw error
  }

  const logger = createLogger(env.LOG_LEVEL)
  // Sentry solo con DSN (spec 5B-1): sin él no se carga el SDK.
  const reportError = env.SENTRY_DSN
    ? await createSentryReporter({ dsn: env.SENTRY_DSN, environment: env.NODE_ENV, release: env.RAILWAY_GIT_COMMIT_SHA })
    : undefined
  if (reportError) logger.info('Sentry activo para errores del servidor')
  const prisma = createPrisma(env.DATABASE_URL)
  const app = createApp({
    env,
    logger,
    prisma,
    reportError,
    images:
      env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
        ? createCloudinaryStorage({
            cloudName: env.CLOUDINARY_CLOUD_NAME,
            apiKey: env.CLOUDINARY_API_KEY,
            apiSecret: env.CLOUDINARY_API_SECRET,
          })
        : null,
    ...(env.RATE_LIMIT_DISABLED && {
      rateLimit: UNLIMITED,
      authRateLimits: UNLIMITED_AUTH,
      storefrontOrderRateLimit: UNLIMITED,
    }),
  })
  if (env.RATE_LIMIT_DISABLED) logger.info('Límites por IP desactivados (solo pruebas E2E)')

  const server: Server = app.listen(env.PORT, (error) => {
    if (error) {
      logger.fatal({ err: error }, 'No se pudo abrir el puerto')
      process.exitCode = 1
      void prisma.$disconnect()
      return
    }
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'API escuchando')
  })

  let closing = false
  const shutdown = (signal: NodeJS.Signals): void => {
    if (closing) return
    closing = true
    logger.info({ signal }, 'Apagando la API')
    const force = setTimeout(() => {
      logger.error('Apagado forzado: quedaron conexiones abiertas')
      process.exit(1)
    }, SHUTDOWN_TIMEOUT_MS)
    force.unref()
    server.close(() => {
      prisma
        .$disconnect()
        .catch((err: unknown) => logger.error({ err }, 'Error al cerrar la conexión a la BD'))
        .finally(() => {
          logger.info('API detenida')
          clearTimeout(force)
        })
    })
    server.closeIdleConnections()
  }

  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}

void main()
