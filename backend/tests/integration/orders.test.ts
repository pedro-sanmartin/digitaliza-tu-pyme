import bcrypt from 'bcrypt'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { captureLogger, testEnv } from '../helpers.js'

/** Criterios 1–8 de la spec 3A-1 contra PostgreSQL real, con un reloj fijo. */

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

/** Un pedido directo en la base, con su código y estado. */
async function seedOrder(
  storeId: string,
  options: {
    code: string
    status?: string
    customer?: string
    createdAt?: string
    deliveredAt?: string
    lines?: { productId: string; quantity: number; unitPriceClp: number }[]
  },
) {
  const lines = options.lines ?? []
  const total = lines.reduce((sum, line) => sum + line.quantity * line.unitPriceClp, 0)
  const status = options.status ?? 'nuevo'
  return prisma.order.create({
    data: {
      storeId,
      orderCode: options.code,
      customerName: options.customer ?? 'Juan Pérez',
      customerPhone: '+56987654321',
      customerEmail: 'juan@correo.cl',
      channel: 'web',
      subtotalClp: total,
      totalClp: total,
      status,
      createdAt: new Date(options.createdAt ?? '2026-12-18T15:00:00Z'),
      deliveredAt: status === 'entregado' ? new Date(options.deliveredAt ?? options.createdAt ?? '2026-12-18T15:00:00Z') : null,
      items: { create: lines.map((line) => ({ ...line, subtotalClp: line.quantity * line.unitPriceClp })) },
    },
  })
}

const stockOf = async (productId: string) =>
  (await prisma.inventory.findUniqueOrThrow({ where: { productId } })).currentStock

const exits = (productId: string) =>
  prisma.inventoryMovement.findMany({ where: { inventory: { productId }, type: 'salida' }, select: { quantity: true, reason: true } })

const setStatus = (app: App, token: string, id: string, body: Record<string, unknown>) =>
  request(app).patch(`/api/v1/orders/${id}/status`).set(auth(token)).send(body)

describe('GET /api/v1/orders', () => {
  it('filtra por estado, busca por código o cliente y resume cada estado y los entregados hoy (criterio 1)', async () => {
    const app = build()
    const rosa = await owner(app)
    const other = await owner(app, 'pedro@verduleria.cl', 'Verdulería El Huerto')
    const hallulla = await product(app, rosa.token, { name: 'Hallulla', priceClp: 200 })
    const empanada = await product(app, rosa.token, { name: 'Empanada de pino', priceClp: 2_000 })

    await seedOrder(rosa.storeId, {
      code: '#0001',
      customer: 'Carmen Silva',
      createdAt: '2026-12-18T16:00:00Z',
      lines: [
        { productId: hallulla, quantity: 10, unitPriceClp: 200 },
        { productId: empanada, quantity: 5, unitPriceClp: 2_000 },
      ],
    })
    await seedOrder(rosa.storeId, { code: '#0002', status: 'en_preparacion', customer: 'Ana Muñoz', createdAt: '2026-12-18T17:00:00Z' })
    await seedOrder(rosa.storeId, { code: '#0003', status: 'entregado', createdAt: '2026-12-18T10:00:00Z' }) // hoy en Chile
    await seedOrder(rosa.storeId, { code: '#0004', status: 'entregado', createdAt: '2026-12-17T15:00:00Z' }) // ayer
    await seedOrder(rosa.storeId, { code: '#0005', status: 'cancelado', createdAt: '2026-12-16T15:00:00Z' })
    await seedOrder(other.storeId, { code: '#0001', status: 'nuevo' })

    const all = await request(app).get('/api/v1/orders').set(auth(rosa.token))
    expect(all.status).toBe(200)
    expect(all.body.summary).toEqual({
      total: 5,
      nuevo: 1,
      en_preparacion: 1,
      despachado: 0,
      entregado: 2,
      cancelado: 1,
      deliveredToday: 1,
    })
    expect((all.body.items as { orderCode: string }[]).map((order) => order.orderCode)).toEqual([
      '#0002',
      '#0001',
      '#0003',
      '#0004',
      '#0005',
    ])
    expect(all.body.items[1]).toMatchObject({
      customerName: 'Carmen Silva',
      channel: 'web',
      totalClp: 12_000,
      status: 'nuevo',
      lines: [
        { name: 'Empanada de pino', quantity: 5 },
        { name: 'Hallulla', quantity: 10 },
      ],
    })
    expect(all.body.items[1]).not.toHaveProperty('customerPhone')
    expect(all.body.pagination).toEqual({ page: 1, pageSize: 20, total: 5, totalPages: 1 })

    const cancelled = await request(app).get('/api/v1/orders').query({ estado: 'cancelado' }).set(auth(rosa.token))
    expect((cancelled.body.items as { orderCode: string }[]).map((order) => order.orderCode)).toEqual(['#0005'])
    expect(cancelled.body.summary.total).toBe(5)

    const byName = await request(app).get('/api/v1/orders').query({ buscar: 'munoz' }).set(auth(rosa.token))
    expect((byName.body.items as { orderCode: string }[]).map((order) => order.orderCode)).toEqual(['#0002'])
    const byCode = await request(app).get('/api/v1/orders').query({ buscar: '#0004' }).set(auth(rosa.token))
    expect((byCode.body.items as { orderCode: string }[]).map((order) => order.orderCode)).toEqual(['#0004'])
    const percent = await request(app).get('/api/v1/orders').query({ buscar: '%' }).set(auth(rosa.token))
    expect(percent.body.items).toEqual([])

    expect((await request(app).get('/api/v1/orders').query({ estado: 'perdido' }).set(auth(rosa.token))).status).toBe(422)
  })
})

describe('GET /api/v1/orders/{id}', () => {
  it('trae las líneas, los datos del cliente y las transiciones; otra tienda 404 (criterios 2 y 8)', async () => {
    const app = build()
    const rosa = await owner(app)
    const other = await owner(app, 'pedro@verduleria.cl', 'Verdulería El Huerto')
    const marraqueta = await product(app, rosa.token, { name: 'Marraqueta', priceClp: 1_500 })
    const order = await seedOrder(rosa.storeId, {
      code: '#0292',
      status: 'en_preparacion',
      lines: [{ productId: marraqueta, quantity: 2, unitPriceClp: 1_500 }],
    })

    const res = await request(app).get(`/api/v1/orders/${order.id}`).set(auth(rosa.token))
    expect(res.status).toBe(200)
    expect(res.body.order).toEqual({
      id: order.id,
      orderCode: '#0292',
      status: 'en_preparacion',
      channel: 'web',
      customer: { name: 'Juan Pérez', phone: '+56987654321', email: 'juan@correo.cl' },
      subtotalClp: 3_000,
      totalClp: 3_000,
      createdAt: '2026-12-18T15:00:00.000Z',
      deliveredAt: null,
      lines: [{ productId: marraqueta, name: 'Marraqueta', quantity: 2, unitPriceClp: 1_500, subtotalClp: 3_000 }],
      transitions: ['despachado', 'cancelado'],
    })

    expect((await request(app).get(`/api/v1/orders/${order.id}`).set(auth(other.token))).status).toBe(404)
    expect((await setStatus(app, other.token, order.id, { status: 'cancelado' })).status).toBe(404)
    expect((await request(app).get('/api/v1/orders/no-es-uuid').set(auth(rosa.token))).status).toBe(422)
  })
})

describe('PATCH /api/v1/orders/{id}/status', () => {
  it('aceptar, despachar (descuenta el stock) y entregar, auditados; las transiciones inválidas son 409 (criterios 3 y 4)', async () => {
    const app = build()
    const rosa = await owner(app)
    const marraqueta = await product(app, rosa.token, { name: 'Marraqueta', priceClp: 1_500, stock: 10 })
    const hallulla = await product(app, rosa.token, { name: 'Hallulla', priceClp: 200, stock: 4 })
    const order = await seedOrder(rosa.storeId, {
      code: '#0292',
      lines: [
        { productId: marraqueta, quantity: 2, unitPriceClp: 1_500 },
        { productId: hallulla, quantity: 4, unitPriceClp: 200 },
      ],
    })

    const skip = await setStatus(app, rosa.token, order.id, { status: 'despachado' })
    expect(skip.status).toBe(409)
    expect(skip.body.detail).toBe('Este pedido está nuevo: no se puede despachar.')

    const accepted = await setStatus(app, rosa.token, order.id, { status: 'en_preparacion' })
    expect(accepted.status).toBe(200)
    expect(accepted.body.order).toMatchObject({ status: 'en_preparacion', transitions: ['despachado', 'cancelado'] })
    expect(await exits(marraqueta)).toEqual([])

    const dispatched = await setStatus(app, rosa.token, order.id, { status: 'despachado' })
    expect(dispatched.status).toBe(200)
    expect(dispatched.body.order).toMatchObject({ status: 'despachado', transitions: ['entregado'] })
    expect(await stockOf(marraqueta)).toBe(8)
    expect(await stockOf(hallulla)).toBe(0)
    expect(await exits(marraqueta)).toEqual([{ quantity: 2, reason: 'Pedido #0292' }])
    expect(await exits(hallulla)).toEqual([{ quantity: 4, reason: 'Pedido #0292' }])

    const cancelDispatched = await setStatus(app, rosa.token, order.id, { status: 'cancelado' })
    expect(cancelDispatched.status).toBe(409)
    expect(cancelDispatched.body.detail).toBe('Este pedido está despachado: no se puede cancelar.')

    const delivered = await setStatus(app, rosa.token, order.id, { status: 'entregado' })
    expect(delivered.status).toBe(200)
    expect(delivered.body.order).toMatchObject({ status: 'entregado', deliveredAt: NOW.toISOString(), transitions: [] })
    expect((await setStatus(app, rosa.token, order.id, { status: 'en_preparacion' })).status).toBe(409)

    const audit = await prisma.auditLog.findMany({ where: { entityId: order.id }, orderBy: { createdAt: 'asc' } })
    expect(audit.map((entry) => [entry.action, entry.previousValue, entry.newValue])).toEqual([
      ['order.accept', { status: 'nuevo' }, { status: 'en_preparacion' }],
      ['order.dispatch', { status: 'en_preparacion' }, { status: 'despachado' }],
      ['order.deliver', { status: 'despachado' }, { status: 'entregado' }],
    ])

    const list = await request(app).get('/api/v1/orders').set(auth(rosa.token))
    expect(list.body.summary.deliveredToday).toBe(1)
  })

  it('sin stock suficiente al despachar: 409 que nombra cada producto y nada cambia (criterio 4)', async () => {
    const app = build()
    const rosa = await owner(app)
    const marraqueta = await product(app, rosa.token, { name: 'Marraqueta', stock: 1 })
    const sopaipillas = await product(app, rosa.token, { name: 'Sopaipillas', stock: 0 })
    const hallulla = await product(app, rosa.token, { name: 'Hallulla', stock: 50 })
    const order = await seedOrder(rosa.storeId, {
      code: '#0010',
      status: 'en_preparacion',
      lines: [
        { productId: marraqueta, quantity: 2, unitPriceClp: 1_500 },
        { productId: sopaipillas, quantity: 20, unitPriceClp: 350 },
        { productId: hallulla, quantity: 5, unitPriceClp: 200 },
      ],
    })

    const res = await setStatus(app, rosa.token, order.id, { status: 'despachado' })
    expect(res.status).toBe(409)
    expect(res.body.detail).toBe('No hay stock suficiente para este pedido.')
    expect((res.body.errors as { message: string }[]).map((error) => error.message).sort()).toEqual([
      'Solo queda 1 unidad de Marraqueta; el pedido lleva 2.',
      'Sopaipillas está agotado; el pedido lleva 20.',
    ])
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('en_preparacion')
    expect(await stockOf(hallulla)).toBe(50)
    expect(await exits(hallulla)).toEqual([])
    expect(await prisma.auditLog.count({ where: { entityId: order.id } })).toBe(0)
  })

  it('cancelar un nuevo o en preparación no mueve stock y guarda el motivo (criterio 5)', async () => {
    const app = build()
    const rosa = await owner(app)
    const marraqueta = await product(app, rosa.token, { name: 'Marraqueta', stock: 10 })
    const line = [{ productId: marraqueta, quantity: 3, unitPriceClp: 1_500 }]
    const fresh = await seedOrder(rosa.storeId, { code: '#0001', lines: line })
    const preparing = await seedOrder(rosa.storeId, { code: '#0002', status: 'en_preparacion', lines: line })

    const reasoned = await setStatus(app, rosa.token, fresh.id, { status: 'cancelado', reason: 'El cliente no lo retiró' })
    expect(reasoned.status).toBe(200)
    expect(reasoned.body.order).toMatchObject({ status: 'cancelado', transitions: [] })
    expect((await setStatus(app, rosa.token, preparing.id, { status: 'cancelado' })).status).toBe(200)

    expect(await stockOf(marraqueta)).toBe(10)
    expect(await exits(marraqueta)).toEqual([])
    const audit = await prisma.auditLog.findMany({ where: { action: 'order.cancel' }, orderBy: { createdAt: 'asc' } })
    expect(audit.map((entry) => [entry.entityId, entry.reason])).toEqual([
      [fresh.id, 'El cliente no lo retiró'],
      [preparing.id, null],
    ])
    expect((await setStatus(app, rosa.token, fresh.id, { status: 'cancelado' })).body.detail).toBe('Este pedido ya está cancelado.')
    expect((await setStatus(app, rosa.token, preparing.id, { status: 'despachado', reason: 'x' })).status).toBe(422)
  })

  it('dos despachos simultáneos del mismo pedido descuentan el stock una sola vez (criterio 7)', async () => {
    const app = build()
    const rosa = await owner(app)
    const marraqueta = await product(app, rosa.token, { name: 'Marraqueta', stock: 10 })
    const order = await seedOrder(rosa.storeId, {
      code: '#0001',
      status: 'en_preparacion',
      lines: [{ productId: marraqueta, quantity: 3, unitPriceClp: 1_500 }],
    })

    const results = await Promise.all([1, 2, 3].map(() => setStatus(app, rosa.token, order.id, { status: 'despachado' })))
    expect(results.map((res) => res.status).sort()).toEqual([200, 409, 409])
    expect(await stockOf(marraqueta)).toBe(7)
    expect(await exits(marraqueta)).toHaveLength(1)
  })
})

describe('POST /api/v1/orders', () => {
  it('parte como nuevo, con los precios del catálogo y el código siguiente (criterio 6)', async () => {
    const app = build()
    const rosa = await owner(app)
    const marraqueta = await product(app, rosa.token, { name: 'Marraqueta', priceClp: 1_500, stock: 10 })
    const torta = await product(app, rosa.token, { name: 'Torta de chocolate', priceClp: 18_000, stock: 2, published: false })
    await seedOrder(rosa.storeId, { code: '#0292', status: 'entregado' })
    await seedOrder(rosa.storeId, { code: '#0045' })

    const res = await request(app)
      .post('/api/v1/orders')
      .set(auth(rosa.token))
      .send({
        customerName: 'Juan Pérez',
        customerPhone: '9 8765 4321',
        customerEmail: '',
        channel: 'whatsapp',
        items: [
          { productId: marraqueta, quantity: 2 },
          { productId: torta, quantity: 1 },
        ],
      })
    expect(res.status).toBe(201)
    expect(res.body.order).toMatchObject({
      orderCode: '#0293',
      status: 'nuevo',
      channel: 'whatsapp',
      customer: { name: 'Juan Pérez', phone: '+56987654321', email: null },
      subtotalClp: 21_000,
      totalClp: 21_000,
      createdAt: NOW.toISOString(),
      deliveredAt: null,
      transitions: ['en_preparacion', 'cancelado'],
      lines: [
        { productId: torta, name: 'Torta de chocolate', quantity: 1, unitPriceClp: 18_000, subtotalClp: 18_000 },
        { productId: marraqueta, name: 'Marraqueta', quantity: 2, unitPriceClp: 1_500, subtotalClp: 3_000 },
      ],
    })
    // El stock no se reserva al crear (D-21).
    expect(await stockOf(marraqueta)).toBe(10)

    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'order.create' } })
    expect(audit.newValue).toEqual({ orderCode: '#0293', status: 'nuevo', channel: 'whatsapp', totalClp: 21_000, lines: 2 })
    expect(JSON.stringify(audit)).not.toContain('98765')
  })

  it('la primera venta de una tienda es #0001; un producto ajeno 422 y sin stock 409 (criterio 6)', async () => {
    const app = build()
    const rosa = await owner(app)
    const other = await owner(app, 'pedro@verduleria.cl', 'Verdulería El Huerto')
    const marraqueta = await product(app, rosa.token, { name: 'Marraqueta', stock: 1 })
    const lechuga = await product(app, other.token, { name: 'Lechuga' })
    const body = (items: { productId: string; quantity: number }[]) => ({ customerName: 'Ana Soto', channel: 'tienda_fisica', items })

    const foreign = await request(app)
      .post('/api/v1/orders')
      .set(auth(rosa.token))
      .send(body([{ productId: marraqueta, quantity: 1 }, { productId: lechuga, quantity: 1 }]))
    expect(foreign.status).toBe(422)
    expect(foreign.body.errors).toEqual([{ path: 'items.1.productId', message: 'Ese producto no está en tu catálogo.', code: 'custom' }])

    const shortage = await request(app).post('/api/v1/orders').set(auth(rosa.token)).send(body([{ productId: marraqueta, quantity: 2 }]))
    expect(shortage.status).toBe(409)
    expect(shortage.body.errors).toEqual([
      { path: 'items.0.quantity', message: 'Solo queda 1 unidad de Marraqueta; el pedido lleva 2.', code: 'custom' },
    ])
    expect(await prisma.order.count()).toBe(0)

    const first = await request(app).post('/api/v1/orders').set(auth(rosa.token)).send(body([{ productId: marraqueta, quantity: 1 }]))
    expect(first.status).toBe(201)
    expect(first.body.order.orderCode).toBe('#0001')
    expect((await request(app).post('/api/v1/orders').set(auth(rosa.token)).send({ ...body([]), channel: 'web' })).status).toBe(422)
  })

  it('pedidos simultáneos reciben códigos distintos y correlativos (criterio 6)', async () => {
    const app = build()
    const rosa = await owner(app)
    const marraqueta = await product(app, rosa.token, { name: 'Marraqueta', stock: 100 })
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        request(app)
          .post('/api/v1/orders')
          .set(auth(rosa.token))
          .send({ customerName: `Cliente ${index}`, channel: 'whatsapp', items: [{ productId: marraqueta, quantity: 1 }] }),
      ),
    )
    expect(results.map((res) => res.status)).toEqual([201, 201, 201, 201, 201])
    expect(results.map((res) => res.body.order.orderCode as string).sort()).toEqual(['#0001', '#0002', '#0003', '#0004', '#0005'])
  })
})

describe('acceso y migración', () => {
  it('sin sesión 401, admin_plataforma 403 y sin tienda 409 (criterio 8)', async () => {
    const app = build()
    const id = '00000000-0000-4000-8000-000000000000'
    const routes = [
      ['get', '/api/v1/orders'],
      ['post', '/api/v1/orders'],
      ['get', `/api/v1/orders/${id}`],
      ['patch', `/api/v1/orders/${id}/status`],
    ] as const
    for (const [method, path] of routes) {
      expect((await request(app)[method](path)).status, `${method} ${path}`).toBe(401)
    }

    await prisma.user.create({
      data: { name: 'Soporte', email: 'soporte@digitalizatupyme.cl', passwordHash: await bcrypt.hash(PASSWORD, 4), role: 'admin_plataforma' },
    })
    const login = await request(app).post('/api/v1/auth/login').send({ email: 'soporte@digitalizatupyme.cl', password: PASSWORD })
    for (const [method, path] of routes) {
      expect((await request(app)[method](path).set(auth(login.body.accessToken as string))).status, `${method} ${path}`).toBe(403)
    }

    const noStore = await register(app, 'sin-tienda@panaderia.cl')
    const res = await request(app).get('/api/v1/orders').set(auth(noStore))
    expect(res.status).toBe(409)
    expect(res.body.detail).toBe('Crea tu tienda antes de administrar tus pedidos.')
  })

  it('el CHECK exige la fecha de entrega si y solo si el pedido está entregado', async () => {
    const app = build()
    const rosa = await owner(app)
    const base = { storeId: rosa.storeId, customerName: 'Ana', channel: 'web', subtotalClp: 0, totalClp: 0 }
    await expect(prisma.order.create({ data: { ...base, orderCode: '#0001', status: 'entregado' } })).rejects.toThrow()
    await expect(
      prisma.order.create({ data: { ...base, orderCode: '#0002', status: 'nuevo', deliveredAt: NOW } }),
    ).rejects.toThrow()
  })
})
