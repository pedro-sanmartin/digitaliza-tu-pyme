import { execFileSync } from 'node:child_process'
import bcrypt from 'bcrypt'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { DEFAULT_DEMO_PASSWORD, DEMO_STORE, DEMO_USER, DEMO_WHATSAPP, LAST_WEEK_DAILY_TOTALS } from '../../src/modules/demo/demo-data.js'
import { assertSeedAllowed, seedDemo, SeedRefusedError } from '../../src/modules/demo/demo-seed.js'
import { TEST_DATABASE_URL } from '../setup/test-database.js'

/** Seed demo contra PostgreSQL real (spec 0E-1, criterios 1–6). */

const prisma = createPrisma(TEST_DATABASE_URL)
// 17-12-2026 12:00 en Santiago (verano, UTC−3).
const NOW = new Date('2026-12-17T15:00:00Z')
const options = { password: DEFAULT_DEMO_PASSWORD, bcryptRounds: 4, clock: () => NOW }

afterAll(async () => {
  await prisma.$disconnect()
})

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE "auditoria", "sesiones", "tiendas", "usuarios" RESTART IDENTITY CASCADE')
})

/** Ventas (pedidos entregados) por día de Chile, del más antiguo al más reciente. */
async function dailySales(storeId: string): Promise<{ day: string; total: number }[]> {
  const rows = await prisma.$queryRaw<{ day: string; total: bigint }[]>`
    SELECT to_char(creado_en AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS day, SUM(total_clp) AS total
    FROM ventas WHERE tienda_id = ${storeId}::uuid AND estado = 'entregado'
    GROUP BY 1 ORDER BY 1`
  return rows.map((row) => ({ day: row.day, total: Number(row.total) }))
}

async function snapshot() {
  const store = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO_STORE.slug } })
  const orders = await prisma.order.findMany({
    where: { storeId: store.id },
    orderBy: { orderCode: 'asc' },
    select: { orderCode: true, customerName: true, channel: true, status: true, totalClp: true, createdAt: true },
  })
  const products = await prisma.product.findMany({
    where: { storeId: store.id },
    orderBy: { sku: 'asc' },
    select: { sku: true, name: true, priceClp: true, inventory: { select: { currentStock: true, minimumStock: true } } },
  })
  return { orders, products }
}

describe('seedDemo', () => {
  it('siembra usuaria, tienda, categorías, productos, pedidos activos e historial (criterios 1, 3 y 4)', async () => {
    const summary = await seedDemo(prisma, options)

    const user = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_USER.email }, include: { sessions: true } })
    // Spec 3B-2, decisión 5: celular ficticio para el aviso por WhatsApp de la vitrina.
    expect(user).toMatchObject({ name: DEMO_USER.name, role: 'admin_tienda', privacyConsent: true, phone: DEMO_WHATSAPP })
    expect(await bcrypt.compare(DEFAULT_DEMO_PASSWORD, user.passwordHash)).toBe(true)
    expect(user.sessions).toHaveLength(0)
    expect(await prisma.auditLog.count({ where: { action: 'auth.registro', actorId: user.id } })).toBe(1)

    const store = await prisma.store.findUniqueOrThrow({
      where: { slug: DEMO_STORE.slug },
      include: { plan: true, subscriptions: true, categories: true },
    })
    expect(store).toMatchObject({ name: DEMO_STORE.name, userId: user.id, onboardingStatus: 'completo' })
    expect(store.plan.code).toBe('emprendedor')
    expect(store.subscriptions.map((subscription) => subscription.status)).toEqual(['activa'])
    expect(store.categories.map((category) => category.name).sort()).toEqual(['Empanadas y frituras', 'Panes', 'Pastelería'])

    // RB-03: bajo = stock_actual <= stock_minimo; agotado = 0.
    const { products, orders } = await snapshot()
    expect(products).toHaveLength(6)
    const low = products.filter((p) => p.inventory && p.inventory.currentStock > 0 && p.inventory.currentStock <= p.inventory.minimumStock)
    const out = products.filter((p) => p.inventory?.currentStock === 0)
    expect(low.map((p) => p.name)).toEqual(['Torta de chocolate'])
    expect(out.map((p) => p.name)).toEqual(['Sopaipillas'])

    // Pedidos activos de P6: los últimos códigos, hoy, con totales calculados (decisiones 4.a y 5.a).
    expect(orders).toHaveLength(summary.orders)
    const active = orders.slice(-6)
    expect(active.map((order) => order.orderCode)).toEqual(summary.activeOrderCodes)
    expect(active.map((order) => [order.customerName, order.status, order.totalClp])).toEqual([
      ['María Torres', 'entregado', 4_800],
      ['Pedro González', 'en_preparacion', 7_000],
      ['Carmen Silva', 'nuevo', 23_000],
      ['Luis Rojas', 'despachado', 5_400],
      ['Ana Muñoz', 'en_preparacion', 12_000],
      ['Juan Pérez', 'nuevo', 3_000],
    ])
    for (const order of active) {
      expect(order.createdAt.getTime()).toBeLessThan(NOW.getTime())
      expect(order.createdAt.getTime()).toBeGreaterThanOrEqual(new Date('2026-12-17T03:00:00Z').getTime()) // 00:00 en Chile
    }
    // Los códigos siguen el orden de las fechas.
    const byDate = [...orders].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map((order) => order.orderCode)
    expect(byDate).toEqual(orders.map((order) => order.orderCode))

    // Ventas por día de Chile: 8 semanas terminando hoy; los últimos 7 días son los de P7.
    const sales = await dailySales(store.id)
    expect(sales).toHaveLength(56)
    expect(sales.at(-1)?.day).toBe('2026-12-17')
    expect(sales.at(0)?.day).toBe('2026-10-23')
    expect(sales.slice(-7).map((row) => row.total)).toEqual([...LAST_WEEK_DAILY_TOTALS])
    expect(sales.slice(-7).reduce((sum, row) => sum + row.total, 0)).toBe(285_000)
    for (const row of sales) {
      expect(row.total).toBeGreaterThanOrEqual(32_000)
      expect(row.total).toBeLessThanOrEqual(50_000)
    }
  })

  it('correrlo dos veces deja exactamente los mismos datos, sin duplicar (criterio 2)', async () => {
    await seedDemo(prisma, options)
    const first = await snapshot()
    await seedDemo(prisma, options)
    const second = await snapshot()
    expect(second).toEqual(first)
    expect(await prisma.user.count({ where: { email: DEMO_USER.email } })).toBe(1)
    expect(await prisma.store.count({ where: { slug: DEMO_STORE.slug } })).toBe(1)
  })

  it('restablece la demo: lo que se cambió en ella vuelve a su estado inicial (decisión 2.a)', async () => {
    await seedDemo(prisma, options)
    const before = await snapshot()
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO_STORE.slug } })
    await prisma.product.updateMany({ where: { storeId: store.id }, data: { priceClp: 1 } })
    await prisma.order.deleteMany({ where: { storeId: store.id, status: 'nuevo' } })
    await prisma.user.update({ where: { email: DEMO_USER.email }, data: { failedLogins: 3 } })

    await seedDemo(prisma, options)
    expect(await snapshot()).toEqual(before)
    expect((await prisma.user.findUniqueOrThrow({ where: { email: DEMO_USER.email } })).failedLogins).toBe(0)
  })

  it('no toca otras cuentas ni tiendas (criterio 6)', async () => {
    const plan = await prisma.plan.findUniqueOrThrow({ where: { code: 'gratuito' } })
    const other = await prisma.user.create({
      data: { name: 'Otra', email: 'otra@tienda.example', passwordHash: 'x', privacyConsent: true, privacyConsentAt: NOW },
    })
    const otherStore = await prisma.store.create({ data: { userId: other.id, planId: plan.id, name: 'Otra tienda', slug: 'otra-tienda' } })
    await prisma.product.create({ data: { storeId: otherStore.id, name: 'Queque', priceClp: 5_000 } })
    await prisma.order.create({
      data: { storeId: otherStore.id, orderCode: '#0001', customerName: 'X', channel: 'web', subtotalClp: 1, totalClp: 1 },
    })

    await seedDemo(prisma, options)
    await seedDemo(prisma, options)

    expect(await prisma.user.findUnique({ where: { id: other.id } })).not.toBeNull()
    expect(await prisma.product.count({ where: { storeId: otherStore.id } })).toBe(1)
    expect(await prisma.order.findMany({ where: { storeId: otherStore.id }, select: { orderCode: true } })).toEqual([{ orderCode: '#0001' }])
  })

  it('se niega si el slug demo pertenece a otra cuenta, sin borrar nada', async () => {
    const plan = await prisma.plan.findUniqueOrThrow({ where: { code: 'gratuito' } })
    const owner = await prisma.user.create({
      data: { name: 'Dueña real', email: 'real@tienda.example', passwordHash: 'x', privacyConsent: true, privacyConsentAt: NOW },
    })
    await prisma.store.create({ data: { userId: owner.id, planId: plan.id, name: 'Real', slug: DEMO_STORE.slug } })

    await expect(seedDemo(prisma, options)).rejects.toBeInstanceOf(SeedRefusedError)
    expect(await prisma.store.findUniqueOrThrow({ where: { slug: DEMO_STORE.slug } })).toMatchObject({ userId: owner.id })
    expect(await prisma.user.count({ where: { email: DEMO_USER.email } })).toBe(0)
  })

  it('rechaza una contraseña demo que no cumple la política de 0C-1', async () => {
    await expect(seedDemo(prisma, { ...options, password: 'corta' })).rejects.toThrow()
  })
})

describe('protección de producción (criterio 5)', () => {
  it('assertSeedAllowed: producción sin DEMO_MODE se rechaza; con DEMO_MODE=true o en desarrollo, no', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'production' })).toThrow(SeedRefusedError)
    expect(() => assertSeedAllowed({ NODE_ENV: 'production', DEMO_MODE: 'false' })).toThrow(SeedRefusedError)
    expect(() => assertSeedAllowed({ NODE_ENV: 'production', DEMO_MODE: 'true' })).not.toThrow()
    expect(() => assertSeedAllowed({ NODE_ENV: 'development' })).not.toThrow()
  })

  it('el comando real termina con error y no escribe nada', async () => {
    let exitCode = 0
    let output = ''
    try {
      execFileSync(process.execPath, ['--import', 'tsx', 'prisma/seed.ts'], {
        env: { ...process.env, NODE_ENV: 'production', DEMO_MODE: '', DATABASE_URL: TEST_DATABASE_URL },
        stdio: 'pipe',
      })
    } catch (error) {
      const failure = error as { status: number; stderr: Buffer }
      exitCode = failure.status
      output = failure.stderr.toString()
    }
    expect(exitCode).not.toBe(0)
    expect(output).toContain('DEMO_MODE=true')
    expect(await prisma.user.count()).toBe(0)
    expect(await prisma.store.count()).toBe(0)
  })
})
