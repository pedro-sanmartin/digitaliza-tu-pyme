import { createPrisma } from '../src/shared/db/prisma.js'
import { systemClock } from '../src/shared/clock.js'
import { DEFAULT_DEMO_PASSWORD, DEFAULT_SUPPORT_PASSWORD, DEMO_STORE, DEMO_SUPPORT_USER, DEMO_USER } from '../src/modules/demo/demo-data.js'
import { assertSeedAllowed, seedDemo, SeedRefusedError } from '../src/modules/demo/demo-seed.js'

/**
 * Seed demo "Panadería Doña Rosa" (spec 0E-1): `npm run db:seed` o `npx prisma db seed`.
 * Restablece la tienda demo; nunca corre en producción sin DEMO_MODE=true.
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

  console.error(`seed demo → ${describeDatabase(url)}`)
  const prisma = createPrisma(url)
  try {
    const summary = await seedDemo(prisma, {
      password: process.env.DEMO_PASSWORD || DEFAULT_DEMO_PASSWORD,
      supportPassword: process.env.SUPPORT_PASSWORD || DEFAULT_SUPPORT_PASSWORD,
      bcryptRounds,
      clock: systemClock,
    })
    console.error(
      `listo: "${DEMO_STORE.name}" con ${summary.products} productos y ${summary.orders} pedidos ` +
        `(activos ${summary.activeOrderCodes[0]}–${summary.activeOrderCodes.at(-1)}). Cuenta: ${DEMO_USER.email}; soporte: ${DEMO_SUPPORT_USER.email}`,
    )
  } finally {
    await prisma.$disconnect()
  }
}

try {
  await main()
} catch (error) {
  console.error(`seed demo: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}
