import bcrypt from 'bcrypt'
import { createPrisma } from '../src/shared/db/prisma.js'

/**
 * Usuarios de prueba para los E2E del frontend (spec 0C-2, decisión 6.a). Idempotente: crea o
 * reinicia cada usuario (contraseña, intentos fallidos, bloqueo y sesiones) antes de cada corrida.
 * Por seguridad solo funciona contra una BD cuyo nombre termina en `_test`.
 */
export const E2E_PASSWORD = 'pan amasado de la casa'
const USERS = ['login', 'sesion', 'redirect', 'logout', 'bloqueo', 'refresh'] as const

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL ?? ''
  const database = url ? new URL(url).pathname.slice(1) : ''
  if (!database.endsWith('_test')) {
    throw new Error(`e2e-users solo se ejecuta contra una BD *_test (recibido: "${database}")`)
  }
  const prisma = createPrisma(url)
  try {
    const passwordHash = await bcrypt.hash(E2E_PASSWORD, 4)
    const now = new Date()
    for (const name of USERS) {
      const email = `e2e-${name}@pyme.cl`
      const data = { passwordHash, active: true, failedLogins: 0, lockedUntil: null }
      const user = await prisma.user.upsert({
        where: { email },
        update: data,
        create: { ...data, name: `E2E ${name}`, email, privacyConsent: true, privacyConsentAt: now },
      })
      await prisma.session.deleteMany({ where: { userId: user.id } })
    }
    console.error(`e2e-users: ${USERS.length} usuarios listos en ${database}`)
  } finally {
    await prisma.$disconnect()
  }
}

await main()
