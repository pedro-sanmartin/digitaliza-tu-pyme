import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import { ADVANCED_ONLY } from '../../src/modules/reports/reports.service.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { captureLogger, testEnv } from '../helpers.js'

/**
 * Criterios 1–6 de la spec 3C-1 contra PostgreSQL real, con un reloj fijo.
 * Las tiendas no usan el slug de la demo: esta base la comparte la E2E del frontend.
 */

const prisma = createPrisma(process.env.DATABASE_URL ?? '')
afterAll(async () => {
  await prisma.$disconnect()
})

/** Correlativo de los códigos de prueba; vuelve a 1 en cada prueba. */
let sequence = 0

beforeEach(async () => {
  sequence = 0
  await prisma.$executeRawUnsafe(
    'TRUNCATE "auditoria", "sesiones", "detalle_ventas", "ventas", "movimientos_inventario", "inventarios", "productos", "categorias", "suscripciones", "tiendas", "usuarios" RESTART IDENTITY CASCADE',
  )
})

const PASSWORD = 'pan amasado de la casa'
/** 18 de diciembre de 2026, 23:30 en Chile (02:30 UTC del día siguiente). Los 7 días: del 12 al 18. */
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

interface Owner {
  token: string
  storeId: string
  products: Record<string, string>
}

async function owner(app: App, email = 'rosa@laespiga.cl', storeName = 'Panadería La Espiga'): Promise<Owner> {
  const register = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Rosa Pérez', email, password: PASSWORD, acceptPrivacy: true })
  expect(register.status).toBe(201)
  const token = register.body.accessToken as string
  const store = await request(app)
    .post('/api/v1/stores')
    .set(auth(token))
    .send({ name: storeName, category: 'panaderia', whatsapp: '9 1234 5678' })
  expect(store.status).toBe(201)
  const products: Record<string, string> = {}
  for (const [name, priceClp] of [
    ['Marraqueta', 1500],
    ['Hallulla', 1200],
    ['Torta de chocolate', 12000],
  ] as const) {
    const res = await request(app).post('/api/v1/products').set(auth(token)).send({ name, priceClp, stock: 100 })
    expect(res.status).toBe(201)
    products[name] = res.body.product.id as string
  }
  return { token, storeId: store.body.store.id as string, products }
}

async function upgrade(storeId: string): Promise<void> {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { code: 'emprendedor' } })
  await prisma.store.update({ where: { id: storeId }, data: { planId: plan.id } })
}

/** Un pedido directo en la base, con sus líneas `[producto, cantidad, precio]`. */
async function order(
  shop: Owner,
  createdAt: string,
  lines: [string, number, number][],
  options: { status?: string; customer?: string; channel?: string } = {},
) {
  sequence += 1
  const totalClp = lines.reduce((sum, [, quantity, price]) => sum + quantity * price, 0)
  const status = options.status ?? 'entregado'
  return prisma.order.create({
    data: {
      storeId: shop.storeId,
      orderCode: `PED-${sequence}`,
      customerName: options.customer ?? 'Juan Pérez',
      channel: options.channel ?? 'whatsapp',
      subtotalClp: totalClp,
      totalClp,
      status,
      createdAt: new Date(createdAt),
      deliveredAt: status === 'entregado' ? new Date(createdAt) : null,
      items: {
        create: lines.map(([name, quantity, unitPriceClp]) => ({
          productId: shop.products[name] ?? '',
          quantity,
          unitPriceClp,
          subtotalClp: quantity * unitPriceClp,
        })),
      },
    },
  })
}

/** Las ventas del 12 al 18 de diciembre más las que no deben contar. */
async function week(app: App, shop: Owner): Promise<void> {
  await order(shop, '2026-12-19T02:20:00Z', [['Marraqueta', 2, 1500]], { status: 'nuevo' }) // 18-12 23:20 en Chile
  await order(shop, '2026-12-15T15:00:00Z', [['Hallulla', 2, 1200]], { channel: 'web' })
  await order(shop, '2026-12-12T03:00:00Z', [['Torta de chocolate', 1, 12000]]) // 12-12 00:00 en Chile
  await order(shop, '2026-12-12T02:59:00Z', [['Marraqueta', 3, 1500]], { customer: 'Antes del período' }) // 11-12 23:59
  await order(shop, '2026-12-16T15:00:00Z', [['Torta de chocolate', 8, 12000]], { status: 'cancelado' })
  const other = await owner(app, 'pedro@verduleria.cl', 'Verdulería El Huerto')
  await order(other, '2026-12-16T15:00:00Z', [['Marraqueta', 50, 1500]])
}

const sales = (app: App, token: string, query: Record<string, string> = {}) =>
  request(app).get('/api/v1/reports/sales').query(query).set(auth(token))
const csv = (app: App, token: string, query: Record<string, string> = {}) =>
  request(app).get('/api/v1/reports/sales.csv').query(query).set(auth(token))

describe('GET /api/v1/reports/sales', () => {
  it('plan gratuito: los últimos 7 días, sin cancelados ni otra tienda, igual que el Inicio (criterios 1 y 2)', async () => {
    const app = build()
    const rosa = await owner(app)
    await week(app, rosa)

    const res = await sales(app, rosa.token)
    expect(res.status).toBe(200)
    expect(res.body.period).toEqual({ key: '7d', from: '2026-12-12', to: '2026-12-18', days: 7 })
    expect(res.body.plan).toEqual({ name: 'Plan Gratuito', advancedReports: false })
    expect(res.body.summary).toEqual({
      salesClp: 17_400,
      orders: 3,
      averageTicketClp: 5800,
      topProduct: { name: 'Marraqueta', units: 2 },
    })
    expect(res.body.series.granularity).toBe('day')
    expect(res.body.series.points).toHaveLength(7)
    expect(res.body.series.points.filter((point: { totalClp: number }) => point.totalClp > 0)).toEqual([
      { start: '2026-12-12', end: '2026-12-12', totalClp: 12_000, orders: 1 },
      { start: '2026-12-15', end: '2026-12-15', totalClp: 2400, orders: 1 },
      { start: '2026-12-18', end: '2026-12-18', totalClp: 3000, orders: 1 },
    ])
    // Empate en unidades: gana el de mayor monto.
    expect(res.body.topProducts).toEqual([
      { productId: rosa.products.Marraqueta, name: 'Marraqueta', units: 2, totalClp: 3000 },
      { productId: rosa.products.Hallulla, name: 'Hallulla', units: 2, totalClp: 2400 },
      { productId: rosa.products['Torta de chocolate'], name: 'Torta de chocolate', units: 1, totalClp: 12_000 },
    ])
    expect(res.body.comparison).toBeNull()
    expect(res.body.channels).toBeNull()

    const dashboard = await request(app).get('/api/v1/dashboard').set(auth(rosa.token))
    expect(dashboard.body.week.map((day: { totalClp: number }) => day.totalClp)).toEqual(
      res.body.series.points.map((point: { totalClp: number }) => point.totalClp),
    )
  })

  it('plan gratuito: otro período o el CSV → 403; un query mal formado → 422 (criterios 3 y 5)', async () => {
    const app = build()
    const rosa = await owner(app)
    const advanced: Record<string, string>[] = [
      { period: '30d' },
      { period: 'month' },
      { period: 'custom', from: '2026-12-01', to: '2026-12-02' },
    ]
    for (const query of advanced) {
      const res = await sales(app, rosa.token, query)
      expect(res.status).toBe(403)
      expect(res.body.detail).toBe(ADVANCED_ONLY)
    }
    const file = await csv(app, rosa.token)
    expect(file.status).toBe(403)
    expect(file.body.detail).toBe(ADVANCED_ONLY)

    expect((await sales(app, rosa.token, { period: 'year' })).status).toBe(422)
    expect((await sales(app, rosa.token, { tienda: 'otra' })).status).toBe(422)
  })

  it('Plan Emprendedor: comparación con el período anterior y canales que suman 100 (criterio 4)', async () => {
    const app = build()
    const rosa = await owner(app)
    await upgrade(rosa.storeId)
    await week(app, rosa)

    const res = await sales(app, rosa.token)
    expect(res.status).toBe(200)
    expect(res.body.plan).toEqual({ name: 'Plan Emprendedor', advancedReports: true })
    // Del 5 al 11: solo el pedido de las 23:59 del 11 en Chile.
    expect(res.body.comparison).toEqual({ from: '2026-12-05', to: '2026-12-11', salesClp: 4500, changePercent: 287 })
    expect(res.body.channels).toEqual([
      { channel: 'whatsapp', orders: 2, totalClp: 15_000, percent: 86 },
      { channel: 'web', orders: 1, totalClp: 2400, percent: 14 },
      { channel: 'tienda_fisica', orders: 0, totalClp: 0, percent: 0 },
    ])
  })

  it('Plan Emprendedor: cada período con sus fechas de Chile y su serie (criterios 4 y 5)', async () => {
    const app = build()
    const rosa = await owner(app)
    await upgrade(rosa.storeId)
    await week(app, rosa)

    const month = await sales(app, rosa.token, { period: 'month' })
    expect(month.body.period).toEqual({ key: 'month', from: '2026-12-01', to: '2026-12-18', days: 18 })
    expect(month.body.series.points).toHaveLength(18)
    expect(month.body.summary.salesClp).toBe(21_900)

    const last = await sales(app, rosa.token, { period: 'last_month' })
    expect(last.body.period).toEqual({ key: 'last_month', from: '2026-11-01', to: '2026-11-30', days: 30 })
    expect(last.body.summary).toEqual({ salesClp: 0, orders: 0, averageTicketClp: null, topProduct: null })
    expect(last.body.comparison).toEqual({ from: '2026-10-02', to: '2026-10-31', salesClp: 0, changePercent: null })

    const thirty = await sales(app, rosa.token, { period: '30d' })
    expect(thirty.body.period).toEqual({ key: '30d', from: '2026-11-19', to: '2026-12-18', days: 30 })

    const year = await sales(app, rosa.token, { period: 'custom', from: '2026-01-01', to: '2026-12-18' })
    expect(year.status).toBe(200)
    expect(year.body.series.granularity).toBe('month')
    expect(year.body.series.points).toHaveLength(12)
    expect(year.body.series.points.at(-1)).toEqual({ start: '2026-12-01', end: '2026-12-18', totalClp: 21_900, orders: 4 })

    const weeks = await sales(app, rosa.token, { period: 'custom', from: '2026-11-01', to: '2026-12-18' })
    expect(weeks.body.series.granularity).toBe('week')

    const future = await sales(app, rosa.token, { period: 'custom', from: '2026-12-01', to: '2026-12-19' })
    expect(future.status).toBe(422)
    expect(future.body.errors).toEqual([
      { path: 'to', message: 'La fecha de término no puede ser posterior a hoy.', code: 'custom' },
    ])
    const tooLong = await sales(app, rosa.token, { period: 'custom', from: '2025-01-01', to: '2026-01-02' })
    expect(tooLong.status).toBe(422)
    expect(tooLong.body.errors[0].path).toBe('to')
  })

  it('sin tienda → 409; sin sesión → 401', async () => {
    const app = build()
    const register = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Sin Tienda', email: 'sin@tienda.cl', password: PASSWORD, acceptPrivacy: true })
    const res = await sales(app, register.body.accessToken as string)
    expect(res.status).toBe(409)
    expect(res.body.detail).toBe('Crea tu tienda antes de ver tus reportes.')
    expect((await request(app).get('/api/v1/reports/sales')).status).toBe(401)
  })
})

describe('GET /api/v1/reports/sales.csv', () => {
  it('CSV para Excel, con fórmulas neutralizadas y auditoría sin datos de clientes (criterio 6)', async () => {
    const app = build()
    const rosa = await owner(app)
    await upgrade(rosa.storeId)
    await week(app, rosa)
    await order(rosa, '2026-12-17T15:00:00Z', [['Hallulla', 1, 1200], ['Torta de chocolate', 1, 12000]], {
      customer: '=HYPERLINK("http://x")',
      channel: 'tienda_fisica',
    })
    await order(rosa, '2026-12-17T16:00:00Z', [['Marraqueta', 1, 1500]], { customer: 'Pérez; hijo', status: 'en_preparacion' })

    const res = await csv(app, rosa.token).buffer(true)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8')
    expect(res.headers['content-disposition']).toBe('attachment; filename="ventas-panaderia-la-espiga-2026-12-12-al-2026-12-18.csv"')
    expect(res.headers['cache-control']).toBe('no-store')
    const text = res.text
    expect(text.charCodeAt(0)).toBe(0xfeff)
    expect(text.slice(1).split('\r\n')).toEqual([
      'Código;Fecha;Hora;Cliente;Canal;Estado;Productos;Total (CLP)',
      'PED-3;12-12-2026;00:00;Juan Pérez;WhatsApp;Entregado;1 Torta de chocolate;12000',
      'PED-2;15-12-2026;12:00;Juan Pérez;Vitrina web;Entregado;2 Hallulla;2400',
      `PED-7;17-12-2026;12:00;"'=HYPERLINK(""http://x"")";Tienda física;Entregado;1 Torta de chocolate + 1 Hallulla;13200`,
      'PED-8;17-12-2026;13:00;"Pérez; hijo";WhatsApp;En preparación;1 Marraqueta;1500',
      'PED-1;18-12-2026;23:20;Juan Pérez;WhatsApp;Nuevo;2 Marraqueta;3000',
      '',
    ])

    const audit = await prisma.auditLog.findMany({ where: { action: 'report.export' } })
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({
      entity: 'tienda',
      entityId: rosa.storeId,
      storeId: rosa.storeId,
      newValue: { report: 'sales', period: '7d', from: '2026-12-12', to: '2026-12-18', rows: 5 },
    })
    expect(JSON.stringify(audit[0])).not.toMatch(/Pérez|HYPERLINK/)
  })
})
