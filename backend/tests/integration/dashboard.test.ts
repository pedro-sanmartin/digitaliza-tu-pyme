import bcrypt from 'bcrypt'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { captureLogger, testEnv } from '../helpers.js'

/** Criterios 1–4 y 7 de la spec 2C-1 contra PostgreSQL real, con un reloj fijo. */

const prisma = createPrisma(process.env.DATABASE_URL ?? '')
afterAll(async () => {
  await prisma.$disconnect()
})

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "auditoria", "sesiones", "detalle_ventas", "ventas", "movimientos_inventario", "inventarios", "productos", "categorias", "suscripciones", "tiendas", "usuarios" RESTART IDENTITY CASCADE',
  )
})

const PASSWORD = 'pan amasado de la casa'
/** 18 de diciembre de 2026, 23:30 en Chile (02:30 UTC del día siguiente). */
const NOW = new Date('2026-12-19T02:30:00Z')
type App = ReturnType<typeof createApp>

function build() {
  return createApp({
    env: testEnv(),
    logger: captureLogger().logger,
    prisma,
    clock: () => NOW,
    rateLimit: { windowMs: 60_000, limit: 10_000 },
  })
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` })

async function register(app: App, email: string): Promise<string> {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Rosa Pérez', email, password: PASSWORD, acceptPrivacy: true })
  expect(res.status).toBe(201)
  return res.body.accessToken as string
}

async function owner(app: App, email = 'rosa@panaderia.cl', storeName = 'Panadería Doña Rosa') {
  const token = await register(app, email)
  const store = await request(app)
    .post('/api/v1/stores')
    .set(auth(token))
    .send({ name: storeName, category: 'panaderia', whatsapp: '9 1234 5678' })
  expect(store.status).toBe(201)
  return { token, storeId: store.body.store.id as string }
}

async function product(app: App, token: string, body: Record<string, unknown>): Promise<string> {
  const res = await request(app)
    .post('/api/v1/products')
    .set(auth(token))
    .send({ priceClp: 1500, stock: 10, ...body })
  expect(res.status).toBe(201)
  return res.body.product.id as string
}

let sequence = 0

/** Un pedido directo en la base (los pedidos llegan en el Sprint 3). */
async function order(
  storeId: string,
  createdAt: string,
  totalClp: number,
  options: { status?: string; customer?: string; items?: { productId: string; quantity: number; unitPriceClp: number }[] } = {},
) {
  sequence += 1
  return prisma.order.create({
    data: {
      storeId,
      orderCode: `#${1000 + sequence}`,
      customerName: options.customer ?? 'Juan Pérez',
      channel: 'whatsapp',
      subtotalClp: totalClp,
      totalClp,
      status: options.status ?? 'entregado',
      createdAt: new Date(createdAt),
      // CHECK ventas_entregado_en_chk (spec 3A-1).
      deliveredAt: (options.status ?? 'entregado') === 'entregado' ? new Date(createdAt) : null,
      items: {
        create: (options.items ?? []).map((item) => ({ ...item, subtotalClp: item.quantity * item.unitPriceClp })),
      },
    },
  })
}

const dashboard = (app: App, token: string) => request(app).get('/api/v1/dashboard').set(auth(token))

describe('GET /api/v1/dashboard', () => {
  it('ventas de hoy contra ayer a la misma hora, sin cancelados ni otra tienda (criterios 1 y 7)', async () => {
    const app = build()
    const rosa = await owner(app)
    const other = await owner(app, 'pedro@verduleria.cl', 'Verdulería El Huerto')

    // Hoy en Chile = 18-12 desde las 03:00 UTC.
    await order(rosa.storeId, '2026-12-18T03:00:00Z', 10_000) // justo a la medianoche de Chile
    await order(rosa.storeId, '2026-12-19T02:00:00Z', 2_000, { status: 'nuevo' })
    await order(rosa.storeId, '2026-12-18T15:00:00Z', 50_000, { status: 'cancelado' })
    await order(rosa.storeId, '2026-12-18T02:59:59Z', 7_000) // 23:59 de ayer en Chile, después de las 23:30
    // Ayer hasta las 23:30 de Chile: 10.000.
    await order(rosa.storeId, '2026-12-17T03:00:00Z', 4_000)
    await order(rosa.storeId, '2026-12-18T02:29:00Z', 6_000)
    await order(other.storeId, '2026-12-18T15:00:00Z', 99_000)

    const res = await dashboard(app, rosa.token)
    expect(res.status).toBe(200)
    expect(res.body.sales).toEqual({ todayClp: 12_000, comparisonClp: 10_000, changePercent: 20 })
  })

  it('sin ventas ayer a esta hora, la variación es null', async () => {
    const app = build()
    const rosa = await owner(app)
    await order(rosa.storeId, '2026-12-18T15:00:00Z', 3_000)
    await order(rosa.storeId, '2026-12-17T15:00:00Z', 5_000, { status: 'cancelado' })

    const res = await dashboard(app, rosa.token)
    expect(res.body.sales).toEqual({ todayClp: 3_000, comparisonClp: 0, changePercent: null })
  })

  it('pendientes, productos del plan y alertas de stock (criterio 2)', async () => {
    const app = build()
    const rosa = await owner(app)
    const other = await owner(app, 'pedro@verduleria.cl', 'Verdulería El Huerto')
    await product(app, rosa.token, { name: 'Queque de vainilla', stock: 0, minimumStock: 3 })
    await product(app, rosa.token, { name: 'Empanada de pino', stock: 3, minimumStock: 5 })
    await product(app, rosa.token, { name: 'Marraqueta', stock: 40, minimumStock: 10 })
    await product(app, other.token, { name: 'Lechuga', stock: 0 })

    for (const status of ['nuevo', 'nuevo', 'en_preparacion', 'despachado', 'entregado', 'cancelado']) {
      await order(rosa.storeId, '2026-12-10T15:00:00Z', 1_000, { status })
    }
    await order(other.storeId, '2026-12-10T15:00:00Z', 1_000, { status: 'nuevo' })

    const res = await dashboard(app, rosa.token)
    expect(res.body.pendingOrders).toBe(3)
    expect(res.body.products).toEqual({ used: 3, limit: 100, planName: 'Plan Gratuito' })
    expect(res.body.stockAlerts).toEqual({ lowStock: 1, outOfStock: 1, total: 2 })
  })

  it('7 días que terminan hoy, en la hora de Chile y con 0 en los días sin ventas (criterio 3)', async () => {
    const app = build()
    const rosa = await owner(app)
    await order(rosa.storeId, '2026-12-12T03:00:00Z', 1_000) // primer instante del 12-12 en Chile
    await order(rosa.storeId, '2026-12-12T02:59:59Z', 9_999) // 11-12 en Chile: fuera de la semana
    await order(rosa.storeId, '2026-12-15T02:00:00Z', 2_500) // 14-12 23:00 en Chile
    await order(rosa.storeId, '2026-12-14T15:00:00Z', 500)
    await order(rosa.storeId, '2026-12-14T16:00:00Z', 8_000, { status: 'cancelado' })
    await order(rosa.storeId, '2026-12-19T02:00:00Z', 4_000) // 18-12 23:00 en Chile

    const res = await dashboard(app, rosa.token)
    expect(res.body.week).toEqual([
      { date: '2026-12-12', totalClp: 1_000, orders: 1 },
      { date: '2026-12-13', totalClp: 0, orders: 0 },
      { date: '2026-12-14', totalClp: 3_000, orders: 2 },
      { date: '2026-12-15', totalClp: 0, orders: 0 },
      { date: '2026-12-16', totalClp: 0, orders: 0 },
      { date: '2026-12-17', totalClp: 0, orders: 0 },
      { date: '2026-12-18', totalClp: 4_000, orders: 1 },
    ])
  })

  it('los 5 pedidos más nuevos de cualquier estado, con el producto de mayor subtotal (criterio 4)', async () => {
    const app = build()
    const rosa = await owner(app)
    const other = await owner(app, 'pedro@verduleria.cl', 'Verdulería El Huerto')
    const marraqueta = await product(app, rosa.token, { name: 'Marraqueta' })
    const torta = await product(app, rosa.token, { name: 'Torta de chocolate' })

    await order(rosa.storeId, '2026-12-13T15:00:00Z', 100, { customer: 'Más antiguo' })
    for (let day = 14; day <= 17; day += 1) {
      await order(rosa.storeId, `2026-12-${day}T15:00:00Z`, day * 100, { customer: `Cliente ${day}` })
    }
    await order(other.storeId, '2026-12-18T20:00:00Z', 5_000, { customer: 'Otra tienda' })
    const newest = await order(rosa.storeId, '2026-12-18T15:00:00Z', 20_400, {
      status: 'cancelado',
      customer: 'Ana Soto',
      items: [
        { productId: marraqueta, quantity: 6, unitPriceClp: 400 },
        { productId: torta, quantity: 1, unitPriceClp: 18_000 },
      ],
    })

    const res = await dashboard(app, rosa.token)
    const recent = res.body.recentOrders as { customerName: string }[]
    expect(recent.map((entry) => entry.customerName)).toEqual([
      'Ana Soto',
      'Cliente 17',
      'Cliente 16',
      'Cliente 15',
      'Cliente 14',
    ])
    expect(res.body.recentOrders[0]).toEqual({
      id: newest.id,
      orderCode: newest.orderCode,
      customerName: 'Ana Soto',
      totalClp: 20_400,
      status: 'cancelado',
      createdAt: '2026-12-18T15:00:00.000Z',
      itemCount: 2,
      firstItem: { name: 'Torta de chocolate', quantity: 1 },
    })
    expect(res.body.recentOrders[1]).toMatchObject({ itemCount: 0, firstItem: null })
  })

  it('una tienda nueva recibe todo en cero', async () => {
    const app = build()
    const rosa = await owner(app)
    const res = await dashboard(app, rosa.token)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      sales: { todayClp: 0, comparisonClp: 0, changePercent: null },
      pendingOrders: 0,
      products: { used: 0 },
      stockAlerts: { total: 0 },
      recentOrders: [],
    })
    expect((res.body.week as { totalClp: number }[]).every((day) => day.totalClp === 0)).toBe(true)
  })

  it('sin tienda 409, sin sesión 401 y admin_plataforma 403 (criterio 7)', async () => {
    const app = build()
    const token = await register(app, 'sin-tienda@panaderia.cl')
    const noStore = await dashboard(app, token)
    expect(noStore.status).toBe(409)
    expect(noStore.body.detail).toBe('Crea tu tienda antes de ver el resumen.')

    expect((await request(app).get('/api/v1/dashboard')).status).toBe(401)

    await prisma.user.create({
      data: {
        name: 'Soporte',
        email: 'soporte@digitalizatupyme.cl',
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        role: 'admin_plataforma',
      },
    })
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'soporte@digitalizatupyme.cl', password: PASSWORD })
    expect((await dashboard(app, login.body.accessToken as string)).status).toBe(403)
  })
})
