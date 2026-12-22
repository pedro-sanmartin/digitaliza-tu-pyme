import { createPrisma } from '../src/shared/db/prisma.js'
import { systemClock } from '../src/shared/clock.js'
import { assertSeedAllowed, SeedRefusedError } from '../src/modules/demo/demo-seed.js'
import { DEFAULT_PILOT_PASSWORD, PILOT_EMAIL_DOMAIN } from '../src/modules/pilot/pilot-data.js'
import { seedPilot } from '../src/modules/pilot/pilot-seed.js'

/**
 * 20 tiendas de ejemplo para medir los KPIs (spec 5B-1): `npm run db:seed:piloto`.
 * Se puede repetir: reemplaza solo las cuentas @piloto.example. Nunca corre en producción sin DEMO_MODE=true.
 */

/** Host y nombre de la BD, sin usuario ni contraseña. */
function describeDatabase(url: string): string {
  try {
    const parsed = new URL(url)
    return `${parsed.hostname}:${parsed.port || '5432'}/${parsed.pathname.slice(1)}`
  } catch {
    return '(DATABASE_URL inválida)'
  }
}

async function main(): Promise<void> {
  assertSeedAllowed(process.env)
  const url = process.env.DATABASE_URL
  if (!url) throw new SeedRefusedError('Falta DATABASE_URL.')
  const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12)
  const bcryptRounds = Number.isInteger(rounds) && rounds >= 4 && rounds <= 15 ? rounds : 12

  console.error(`seed piloto → ${describeDatabase(url)}`)
  const prisma = createPrisma(url)
  try {
    const summary = await seedPilot(prisma, {
      password: process.env.PILOT_PASSWORD || DEFAULT_PILOT_PASSWORD,
      bcryptRounds,
      clock: systemClock,
    })
    console.error(
      `listo: ${summary.stores} tiendas de ejemplo con ${summary.products} productos, ${summary.orders} pedidos ` +
        `y ${summary.npsAnswers} respuestas NPS (reemplazó ${summary.removed} cuentas @${PILOT_EMAIL_DOMAIN}).`,
    )
  } finally {
    await prisma.$disconnect()
  }
}

try {
  await main()
} catch (error) {
  console.error(`seed piloto: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}
