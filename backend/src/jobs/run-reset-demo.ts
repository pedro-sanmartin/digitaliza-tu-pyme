import { systemClock } from '../shared/clock.js'
import { createPrisma } from '../shared/db/prisma.js'
import { createLogger } from '../shared/logger/logger.js'
import { resetDemo } from './reset-demo.job.js'

/**
 * Punto de entrada del job nocturno de la demo (spec 5B-2). En desarrollo: `npm run job:demo`; en
 * producción, el cron `job-demo` de Railway corre `node dist/jobs/run-reset-demo.js`. Necesita
 * `DATABASE_URL`, `DEMO_MODE=true` y, en producción, `DEMO_PASSWORD` y `SUPPORT_PASSWORD`
 * (`BCRYPT_ROUNDS` y `LOG_LEVEL`, opcionales). Sale con código 1 si la ejecución terminó en error.
 */
async function main(): Promise<void> {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('Falta DATABASE_URL.')
    process.exitCode = 1
    return
  }
  const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12)
  const bcryptRounds = Number.isInteger(rounds) && rounds >= 4 && rounds <= 15 ? rounds : 12
  const logger = createLogger(process.env.LOG_LEVEL ?? 'info')
  const db = createPrisma(url)
  try {
    const run = await resetDemo({ db, logger, clock: systemClock, env: process.env, bcryptRounds })
    if (run.status === 'error') process.exitCode = 1
  } finally {
    await db.$disconnect()
  }
}

await main()
