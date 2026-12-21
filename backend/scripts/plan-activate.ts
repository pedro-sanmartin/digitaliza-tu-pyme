import { activateCommand } from '../src/modules/plans/activate-command.js'
import { systemClock } from '../src/shared/clock.js'
import { createPrisma } from '../src/shared/db/prisma.js'

/** `npm run plan:activate -- <slug> <meses>` (spec 4A-1, decisión 1). La lógica vive en `activate-command.ts`. */
const url = process.env.DATABASE_URL
if (!url) {
  console.error('Falta DATABASE_URL.')
  process.exitCode = 1
} else {
  const db = createPrisma(url)
  try {
    const result = await activateCommand({ db, clock: systemClock }, process.argv.slice(2))
    if (result.ok) {
      process.stdout.write(`${result.message}\n`)
    } else {
      console.error(result.message)
      process.exitCode = 1
    }
  } finally {
    await db.$disconnect()
  }
}
