import type { Server } from 'node:http'
import { createApp } from './app.js'
import { EnvError, loadEnv } from './config/env.js'
import { createPrisma } from './shared/db/prisma.js'
import { createLogger } from './shared/logger/logger.js'

const SHUTDOWN_TIMEOUT_MS = 10_000

function main(): void {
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
  const prisma = createPrisma(env.DATABASE_URL)
  const app = createApp({ env, logger, pingDatabase: () => prisma.$queryRaw`SELECT 1` })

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

main()
