import { systemClock } from '../shared/clock.js'
import { createPrisma } from '../shared/db/prisma.js'
import { createLogger } from '../shared/logger/logger.js'
import { expireSubscriptions } from './expire-subscriptions.job.js'

/**
 * Punto de entrada del job diario de vencimiento (spec 4A-1). En desarrollo: `npm run job:subscriptions`;
 * en producción, el cron de Railway (5B-1) corre `node dist/jobs/run-expire-subscriptions.js`.
 * Solo necesita `DATABASE_URL` (y `LOG_LEVEL`, opcional). Sale con código 1 si la ejecución terminó en error.
 */
async function main(): Promise<void> {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('Falta DATABASE_URL.')
    process.exitCode = 1
    return
  }
  const logger = createLogger(process.env.LOG_LEVEL ?? 'info')
  const db = createPrisma(url)
  try {
    const run = await expireSubscriptions({ db, logger, clock: systemClock })
    if (run.status === 'error') process.exitCode = 1
  } finally {
    await db.$disconnect()
  }
}

await main()
