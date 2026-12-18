import bcrypt from 'bcrypt'
import { createPrisma } from '../src/shared/db/prisma.js'

/**
 * Usuarios de prueba para los E2E del frontend (spec 0C-2, decisión 6.a). Idempotente: crea o
 * reinicia cada usuario (contraseña, intentos fallidos, bloqueo y sesiones) antes de cada corrida.
 * Desde 1B-2 cada uno tiene una tienda a medias (paso 2): sin tienda, las pantallas privadas llevan al
 * onboarding; a medias se usa la app y el onboarding sigue disponible (spec 1B-2, decisión 2).
 * Por seguridad solo funciona contra una BD cuyo nombre termina en `_test`.
 */
export const E2E_PASSWORD = 'pan amasado de la casa'
const USERS = [
  // 0C-2 (sesión)
  'login',
  'sesion',
  'redirect',
  'logout',
  'bloqueo',
  'refresh',
  // 0D-1 (layouts): uno por prueba, porque cada login abre una sesión y el máximo es 5 por usuario
  'nav-movil',
  'nav-escritorio',
  'cuenta',
  'no-encontrado',
  'teclado',
  'capturas-1920',
  'capturas-1440',
  'capturas-390',
] as const

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL ?? ''
  const database = url ? new URL(url).pathname.slice(1) : ''
  if (!database.endsWith('_test')) {
    throw new Error(`e2e-users solo se ejecuta contra una BD *_test (recibido: "${database}")`)
  }
  const prisma = createPrisma(url)
  try {
    const passwordHash = await bcrypt.hash(E2E_PASSWORD, 4)
    const plan = await prisma.plan.findUniqueOrThrow({ where: { code: 'gratuito' } })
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
      const store = { name: `Tienda E2E ${name}`, onboardingStatus: 'paso_2', primaryColor: null, secondaryColor: null, paymentMethods: [] }
      const existing = await prisma.store.findUnique({ where: { userId: user.id }, select: { id: true } })
      if (existing) {
        await prisma.store.update({ where: { id: existing.id }, data: store })
      } else {
        await prisma.store.create({
          data: { ...store, userId: user.id, planId: plan.id, slug: `e2e-${name}`, category: 'otro', subscriptions: { create: { planId: plan.id } } },
        })
      }
    }
    console.error(`e2e-users: ${USERS.length} usuarios listos en ${database}`)
  } finally {
    await prisma.$disconnect()
  }
}

await main()
