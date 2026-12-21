import bcrypt from 'bcrypt'
import { createPrisma } from '../src/shared/db/prisma.js'
import { addDays, calendarDateIn, startOfDay, STORE_TIME_ZONE } from '../src/shared/zoned-time.js'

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
  // 2A-2 (catálogo): datos que la API no puede preparar (un pedido) o que serían lentos (100 productos)
  'catalogo-ventas',
  'catalogo-limite',
  // 3C-2 (reportes): tienda completa en el Plan Emprendedor, que la API todavía no permite contratar (4A-1)
  'reportes',
  // 4A-1 (planes): un Plan Emprendedor que vence en 2 días y uno que venció ayer
  'plan-por-vencer',
  'plan-vencido',
  'pago-renovar',
  // 4D-1 (encuesta NPS): tienda de hace 10 días, sin respuestas. Las demás quedan "creadas hoy" para que la
  // encuesta no aparezca en sus pantallas aunque la BD de prueba sea antigua.
  'nps',
] as const

const DAY = 86_400_000

/** Catálogo de cada usuario del catálogo, rehecho en cada corrida (spec 2A-2). */
async function seedCatalog(prisma: ReturnType<typeof createPrisma>, name: string, storeId: string): Promise<void> {
  await prisma.order.deleteMany({ where: { storeId } })
  await prisma.product.deleteMany({ where: { storeId } })
  await prisma.category.deleteMany({ where: { storeId } })
  if (name === 'catalogo-ventas') {
    const product = await prisma.product.create({
      data: { storeId, name: 'Pan con ventas', priceClp: 1500, published: true, inventory: { create: { currentStock: 10 } } },
    })
    await prisma.order.create({
      data: {
        storeId,
        orderCode: 'E2E-1',
        customerName: 'Cliente E2E',
        channel: 'whatsapp',
        subtotalClp: 1500,
        totalClp: 1500,
        status: 'entregado',
        deliveredAt: new Date(), // CHECK ventas_entregado_en_chk (spec 3A-1)
        items: { create: { productId: product.id, quantity: 1, unitPriceClp: 1500, subtotalClp: 1500 } },
      },
    })
  } else if (name === 'catalogo-limite') {
    await prisma.product.createMany({
      data: Array.from({ length: 100 }, (_, i) => ({ storeId, name: `Producto ${i + 1}`, priceClp: 1000 })),
    })
  }
}

/**
 * Suscripciones de los escenarios con plan (spec 4A-1), rehechas en cada corrida:
 * `reportes` en el Plan Emprendedor sin término; `plan-por-vencer` con 2 días por delante;
 * `plan-vencido` de vuelta en el gratuito tras un Plan Emprendedor cuyo último día fue ayer; `pago-renovar`
 * igual que `plan-por-vencer`, para que la E2E de pagos (4B-1) renueve sin tocar las demás. Los pagos de
 * cada tienda se borran en cada corrida.
 */
async function seedSubscriptions(
  prisma: ReturnType<typeof createPrisma>,
  name: string,
  storeId: string,
  freeId: number,
  advancedId: number,
  now: Date,
): Promise<void> {
  await prisma.payment.deleteMany({ where: { storeId } })
  await prisma.subscription.deleteMany({ where: { storeId } })
  if (name === 'reportes') {
    await prisma.subscription.create({ data: { storeId, planId: advancedId, startsAt: now } })
  } else if (name === 'plan-por-vencer' || name === 'pago-renovar') {
    // Último día: pasado mañana en Chile (vence a la medianoche siguiente, decisión 4).
    const endsAt = startOfDay(addDays(calendarDateIn(now, STORE_TIME_ZONE), 3), STORE_TIME_ZONE)
    await prisma.subscription.create({ data: { storeId, planId: advancedId, startsAt: new Date(now.getTime() - 28 * DAY), endsAt } })
  } else {
    const endedAt = startOfDay(calendarDateIn(now, STORE_TIME_ZONE), STORE_TIME_ZONE)
    await prisma.subscription.create({
      data: { storeId, planId: advancedId, status: 'vencida', startsAt: new Date(endedAt.getTime() - 31 * DAY), endsAt: endedAt },
    })
    await prisma.subscription.create({ data: { storeId, planId: freeId, startsAt: endedAt } })
  }
}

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
    const advancedPlan = await prisma.plan.findUniqueOrThrow({ where: { code: 'emprendedor' } })
    const now = new Date()
    // Tickets de corridas anteriores (spec 4D-1): la bandeja muestra hasta 100 abiertos, del más antiguo al más nuevo.
    await prisma.supportTicket.deleteMany({ where: { user: { email: { startsWith: 'e2e-' } } } })
    for (const name of USERS) {
      const email = `e2e-${name}@pyme.cl`
      const data = { passwordHash, active: true, failedLogins: 0, lockedUntil: null }
      const user = await prisma.user.upsert({
        where: { email },
        update: data,
        create: { ...data, name: `E2E ${name}`, email, privacyConsent: true, privacyConsentAt: now },
      })
      await prisma.session.deleteMany({ where: { userId: user.id } })
      await prisma.npsSurvey.deleteMany({ where: { userId: user.id } })
      const planId = name === 'reportes' || name === 'plan-por-vencer' || name === 'pago-renovar' ? advancedPlan.id : plan.id
      const createdAt = name === 'nps' ? new Date(now.getTime() - 10 * DAY) : now
      const store = { name: `Tienda E2E ${name}`, createdAt, onboardingStatus: name === 'reportes' ? 'completo' : 'paso_2', primaryColor: null, secondaryColor: null, paymentMethods: [], planId }
      const existing = await prisma.store.findUnique({ where: { userId: user.id }, select: { id: true } })
      let storeId: string
      if (existing) {
        await prisma.store.update({ where: { id: existing.id }, data: store })
        storeId = existing.id
      } else {
        const created = await prisma.store.create({
          data: { ...store, userId: user.id, slug: `e2e-${name}`, category: 'otro', subscriptions: { create: { planId } } },
        })
        storeId = created.id
      }
      if (name.startsWith('catalogo-') || name === 'reportes') await seedCatalog(prisma, name, storeId)
      if (name === 'reportes' || name.startsWith('plan-') || name.startsWith('pago-')) await seedSubscriptions(prisma, name, storeId, plan.id, advancedPlan.id, now)
    }
    console.error(`e2e-users: ${USERS.length} usuarios listos en ${database}`)
  } finally {
    await prisma.$disconnect()
  }
}

await main()
