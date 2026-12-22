import bcrypt from 'bcrypt'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { DEFAULT_DEMO_PASSWORD, DEMO_STORE } from '../../src/modules/demo/demo-data.js'
import { seedDemo, SeedRefusedError } from '../../src/modules/demo/demo-seed.js'
import { computeKpis, formatKpis } from '../../src/modules/pilot/kpis.js'
import { DEFAULT_PILOT_PASSWORD, PILOT_STORES } from '../../src/modules/pilot/pilot-data.js'
import { pilotEmail, pilotSlug, seedPilot } from '../../src/modules/pilot/pilot-seed.js'
import { TEST_DATABASE_URL } from '../setup/test-database.js'

/** Tiendas de ejemplo y KPIs contra PostgreSQL real (spec 5B-1, criterio 6). */

const prisma = createPrisma(TEST_DATABASE_URL)
// 21-12-2026 12:00 en Santiago (verano, UTC−3).
const NOW = new Date('2026-12-21T15:00:00Z')
const clock = () => NOW
const options = { password: DEFAULT_PILOT_PASSWORD, bcryptRounds: 4, clock }

afterAll(async () => {
  await prisma.$disconnect()
})

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE "auditoria", "sesiones", "pagos", "tiendas", "usuarios" RESTART IDENTITY CASCADE')
})

async function pilotCounts() {
  const pilot = { store: { user: { email: { endsWith: '@piloto.example' } } } }
  return {
    users: await prisma.user.count({ where: { email: { endsWith: '@piloto.example' } } }),
    stores: await prisma.store.count({ where: pilot.store }),
    products: await prisma.product.count({ where: pilot }),
    orders: await prisma.order.count({ where: pilot }),
    payments: await prisma.payment.count({ where: pilot }),
    surveys: await prisma.npsSurvey.count({ where: pilot }),
  }
}

describe('seedPilot', () => {
  it('crea 20 tiendas ficticias con pedidos de 30 días, pagos y NPS, sin tocar la demo', async () => {
    await seedDemo(prisma, { password: DEFAULT_DEMO_PASSWORD, bcryptRounds: 4, clock })
    const demo = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO_STORE.slug }, include: { _count: { select: { orders: true } } } })

    const summary = await seedPilot(prisma, options)
    expect(summary).toMatchObject({ stores: 20, npsAnswers: 17, removed: 0 })
    expect(summary.orders).toBeGreaterThan(300)

    const stores = await prisma.store.findMany({ where: { slug: { endsWith: '-piloto' } }, include: { user: true } })
    expect(stores).toHaveLength(PILOT_STORES.length)
    for (const store of stores) {
      expect(store.user.email).toMatch(/^[a-z0-9-]+@piloto\.example$/)
      expect(store.user).toMatchObject({ role: 'admin_tienda', privacyConsent: true })
    }
    const user = await prisma.user.findUniqueOrThrow({ where: { email: pilotEmail({ key: 'almacen-la-esquina' }) } })
    expect(await bcrypt.compare(DEFAULT_PILOT_PASSWORD, user.passwordHash)).toBe(true)

    // Los pedidos caen en los últimos 30 días, nunca en el futuro, y solo en tiendas con la vitrina lista.
    const range = await prisma.order.aggregate({ where: { store: { slug: { endsWith: '-piloto' } } }, _min: { createdAt: true }, _max: { createdAt: true } })
    expect(range._max.createdAt?.getTime()).toBeLessThan(NOW.getTime())
    expect(NOW.getTime() - (range._min.createdAt?.getTime() ?? 0)).toBeLessThan(31 * 86_400_000)
    const withOrders = await prisma.store.findMany({ where: { slug: { endsWith: '-piloto' }, orders: { some: {} } }, select: { onboardingStatus: true } })
    expect(withOrders.every((store) => store.onboardingStatus === 'completo')).toBe(true)

    // La tienda con el plan vencido volvió al gratuito y conserva su pago aprobado.
    const expired = await prisma.store.findUniqueOrThrow({
      where: { slug: pilotSlug({ key: 'cafe-grano-de-oro' }) },
      include: { plan: true, subscriptions: { orderBy: { startsAt: 'asc' } }, payments: true },
    })
    expect(expired.plan.code).toBe('gratuito')
    expect(expired.subscriptions.map((subscription) => subscription.status)).toEqual(['cancelada', 'vencida', 'activa'])
    expect(expired.payments).toMatchObject([{ status: 'aprobado', months: 1, amountClp: 9990 }])

    const demoAfter = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO_STORE.slug }, include: { _count: { select: { orders: true } } } })
    expect(demoAfter.id).toBe(demo.id)
    expect(demoAfter._count.orders).toBe(demo._count.orders)
  })

  it('se puede repetir sin duplicar: reemplaza solo las cuentas de ejemplo', async () => {
    await seedPilot(prisma, options)
    const first = await pilotCounts()
    const second = await seedPilot(prisma, options)
    expect(second.removed).toBe(20)
    expect(await pilotCounts()).toEqual(first)
    expect(first).toMatchObject({ users: 20, stores: 20, payments: 4, surveys: 17 })
  })

  it('se niega si el slug de una tienda de ejemplo es de otra cuenta', async () => {
    const owner = await prisma.user.create({
      data: { name: 'Otra Persona', email: 'otra@pyme.example', passwordHash: 'x', role: 'admin_tienda', privacyConsent: true, privacyConsentAt: NOW },
    })
    const plan = await prisma.plan.findUniqueOrThrow({ where: { code: 'gratuito' } })
    await prisma.store.create({ data: { userId: owner.id, planId: plan.id, name: 'Otra', slug: pilotSlug({ key: 'verduleria-el-huerto' }) } })
    await expect(seedPilot(prisma, options)).rejects.toThrow(SeedRefusedError)
    expect(await prisma.store.count()).toBe(1)
  })
})

describe('computeKpis', () => {
  it('mide activación, conversión freemium y NPS sobre las 20 tiendas de ejemplo', async () => {
    await seedPilot(prisma, options)
    const report = await computeKpis(prisma, { now: NOW, scope: 'piloto' })
    expect(report).toMatchObject({
      stores: 20,
      // 14 con el onboarding completo y productos publicados; Librería (sin publicar) y las 5 a medias no cuentan.
      activated: 14,
      activationRate: 70,
      // Emprendedor vigente en 3 tiendas; la del plan vencido no cuenta.
      paid: 3,
      conversionRate: 15,
      nps: { responses: 17, promoters: 10, passives: 5, detractors: 2, score: 47 },
    })
    const text = formatKpis(report)
    expect(text).toContain('Activación (D-22):     70 % (14 de 20) · meta ≥ 60 % · cumple')
    expect(text).toContain('Conversión freemium:   15 % (3 de 20)')
    expect(text).toContain('NPS:                   47 (17 respuestas')
  })

  it('con tiendas reales: excluye la demo y las cuentas eliminadas, y usa la última respuesta NPS de cada usuario', async () => {
    await seedDemo(prisma, { password: DEFAULT_DEMO_PASSWORD, bcryptRounds: 4, clock })
    await seedPilot(prisma, options)
    // Una tienda eliminada (anonimizada) no cuenta.
    await prisma.store.update({ where: { slug: pilotSlug({ key: 'moda-calle-ocho' }) }, data: { active: false } })
    // El detractor de Florería vuelve a responder un 9: cuenta solo su última respuesta.
    const florist = await prisma.store.findUniqueOrThrow({ where: { slug: pilotSlug({ key: 'floreria-los-aromos' }) } })
    await prisma.npsSurvey.create({ data: { storeId: florist.id, userId: florist.userId, score: 9, createdAt: new Date(NOW.getTime() - 60_000) } })

    const report = await computeKpis(prisma, { now: NOW })
    expect(report).toMatchObject({
      scope: 'todas',
      stores: 19,
      activated: 14,
      paid: 3,
      nps: { responses: 17, promoters: 11, detractors: 1, score: 59 },
    })
    expect(report.activationRate).toBe(73.7)
  })

  it('sin tiendas no inventa porcentajes', async () => {
    const report = await computeKpis(prisma, { now: NOW })
    expect(report).toMatchObject({ stores: 0, activationRate: null, conversionRate: null, nps: { responses: 0, score: null } })
    expect(formatKpis(report)).toContain('sin datos')
  })
})
