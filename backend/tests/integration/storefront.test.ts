import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import type { RateLimitOptions } from '../../src/shared/middleware/security.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { captureLogger, testEnv } from '../helpers.js'

/** Criterios 1–8 de la spec 3B-1 contra PostgreSQL real, con un reloj fijo. */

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
const NOW = new Date('2026-12-20T15:00:00Z')
type App = ReturnType<typeof createApp>

function build(storefrontOrderRateLimit: RateLimitOptions = { windowMs: 60_000, limit: 10_000 }) {
  return createApp({
    env: testEnv(),
    logger: captureLogger().logger,
    prisma,
    clock: () => NOW,
    rateLimit: { windowMs: 60_000, limit: 10_000 },
    storefrontOrderRateLimit,
  })
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` })

/** Tienda con el onboarding completo, medios de pago y descripción. */
async function owner(app: App, email = 'rosa@panaderia.cl', storeName = 'Panadería La Espiga') {
  const reg = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Rosa Pérez', email, password: PASSWORD, acceptPrivacy: true })
  expect(reg.status).toBe(201)
  const token = reg.body.accessToken as string
  const store = await request(app)
    .post('/api/v1/stores')
    .set(auth(token))
    .send({ name: storeName, category: 'panaderia', whatsapp: '9 1234 5678' })
  expect(store.status).toBe(201)
  const storeId = store.body.store.id as string
  const slug = store.body.store.slug as string
  await prisma.store.update({
    where: { id: storeId },
    data: { onboardingStatus: 'completo', paymentMethods: ['efectivo', 'transferencia'], description: 'Pan del día.' },
  })
  return { token, storeId, slug }
}

async function product(app: App, token: string, body: Record<string, unknown>): Promise<string> {
  const res = await request(app)
    .post('/api/v1/products')
    .set(auth(token))
    .send({ priceClp: 1500, stock: 10, published: true, ...body })
  expect(res.status).toBe(201)
  return res.body.product.id as string
}

async function category(app: App, token: string, name: string): Promise<number> {
  const res = await request(app).post('/api/v1/categories').set(auth(token)).send({ name })
  expect(res.status).toBe(201)
  return res.body.category.id as number
}

const customer = { customerName: 'Juan Pérez', customerPhone: '9 8765 4321' }
const order = (app: App, slug: string, body: Record<string, unknown>) =>
  request(app).post(`/api/v1/storefront/${slug}/orders`).send(body)

describe('GET /api/v1/storefront/:slug', () => {
  it('trae la tienda, sus categorías con productos publicados y solo los publicados, sin stock ni SKU (criterio 1)', async () => {
    const app = build()
    const rosa = await owner(app)
    const panes = await category(app, rosa.token, 'Panes')
    await category(app, rosa.token, 'Tortas') // sin productos publicados
    const dulces = await category(app, rosa.token, 'Dulces')
    const hallulla = await product(app, rosa.token, { name: 'Hallulla', priceClp: 200, categoryId: panes, sku: 'PAN-01' })
    const sopaipilla = await product(app, rosa.token, { name: 'Sopaipilla', priceClp: 300, stock: 0 })
    await product(app, rosa.token, { name: 'Torta de mil hojas', categoryId: dulces, published: false })
    await product(app, rosa.token, { name: 'Berlín', categoryId: dulces, priceClp: 900 })

    const res = await request(app).get(`/api/v1/storefront/${rosa.slug}`)
    expect(res.status).toBe(200)
    expect(res.body.store).toEqual({
      name: 'Panadería La Espiga',
      slug: rosa.slug,
      category: { code: 'panaderia', label: 'Panadería y pastelería' },
      description: 'Pan del día.',
      logoUrl: null,
      primaryColor: null,
      secondaryColor: null,
      whatsapp: '+56912345678',
      paymentMethods: ['efectivo', 'transferencia'],
    })
    expect(res.body.categories).toEqual([
      { id: dulces, name: 'Dulces' },
      { id: panes, name: 'Panes' },
    ])
    expect(res.body.products.map((item: { name: string }) => item.name)).toEqual(['Berlín', 'Hallulla', 'Sopaipilla'])
    expect(res.body.products[1]).toEqual({
      id: hallulla,
      name: 'Hallulla',
      description: null,
      priceClp: 200,
      imageUrl: null,
      categoryId: panes,
      available: true,
    })
    expect(res.body.products.find((item: { id: string }) => item.id === sopaipilla).available).toBe(false)
    const raw = JSON.stringify(res.body)
    for (const hidden of ['PAN-01', 'stock', 'sku', 'rosa@panaderia.cl', rosa.storeId, 'plan']) expect(raw).not.toContain(hidden)
  })

  it('una tienda inexistente, inactiva, con onboarding a medias o con el usuario inactivo es 404 (criterio 2)', async () => {
    const app = build()
    const rosa = await owner(app)
    const hallulla = await product(app, rosa.token, { name: 'Hallulla' })
    const body = { ...customer, items: [{ productId: hallulla, quantity: 1 }] }
    const expectHidden = async (slug: string) => {
      const get = await request(app).get(`/api/v1/storefront/${slug}`)
      expect(get.status).toBe(404)
      expect(get.body.detail).toBe('Tienda no encontrada')
      expect((await order(app, slug, body)).status).toBe(404)
    }

    await expectHidden('no-existe')
    expect((await order(app, 'no-existe', {})).status).toBe(404)
    await expectHidden('Mal-Formado')
    await prisma.store.update({ where: { id: rosa.storeId }, data: { onboardingStatus: 'paso_3' } })
    await expectHidden(rosa.slug)
    await prisma.store.update({ where: { id: rosa.storeId }, data: { onboardingStatus: 'completo', active: false } })
    await expectHidden(rosa.slug)
    await prisma.store.update({ where: { id: rosa.storeId }, data: { active: true } })
    await prisma.user.updateMany({ data: { active: false } })
    await expectHidden(rosa.slug)
    expect(await prisma.order.count()).toBe(0)
  })
})

describe('POST /api/v1/storefront/:slug/orders', () => {
  it('crea un pedido Nuevo con canal web, precios del catálogo y código siguiente; aparece en Pedidos (criterio 3 y 8)', async () => {
    const app = build()
    const rosa = await owner(app)
    const hallulla = await product(app, rosa.token, { name: 'Hallulla', priceClp: 200 })
    const empanada = await product(app, rosa.token, { name: 'Empanada de pino', priceClp: 2_000 })
    await prisma.order.create({
      data: {
        storeId: rosa.storeId,
        orderCode: '#0292',
        customerName: 'Ana',
        channel: 'whatsapp',
        subtotalClp: 0,
        totalClp: 0,
        status: 'entregado',
        createdAt: new Date('2026-12-19T15:00:00Z'),
        deliveredAt: new Date('2026-12-19T15:00:00Z'),
      },
    })

    const res = await order(app, rosa.slug, {
      ...customer,
      customerEmail: 'Juan@Correo.cl',
      website: '',
      items: [
        { productId: hallulla, quantity: 10 },
        { productId: empanada, quantity: 2 },
      ],
    })
    expect(res.status).toBe(201)
    expect(res.body).toEqual({
      order: {
        orderCode: '#0293',
        createdAt: NOW.toISOString(),
        customerName: 'Juan Pérez',
        lines: [
          { name: 'Empanada de pino', quantity: 2, unitPriceClp: 2_000, subtotalClp: 4_000 },
          { name: 'Hallulla', quantity: 10, unitPriceClp: 200, subtotalClp: 2_000 },
        ],
        totalClp: 6_000,
      },
      store: { name: 'Panadería La Espiga', slug: rosa.slug, whatsapp: '+56912345678', paymentMethods: ['efectivo', 'transferencia'] },
    })
    expect(JSON.stringify(res.body)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/)

    const saved = await prisma.order.findFirstOrThrow({ where: { orderCode: '#0293' } })
    expect(saved).toMatchObject({
      status: 'nuevo',
      channel: 'web',
      customerPhone: '+56987654321',
      customerEmail: 'juan@correo.cl',
      totalClp: 6_000,
      subtotalClp: 6_000,
    })
    // D-21: no reserva stock.
    expect((await prisma.inventory.findUniqueOrThrow({ where: { productId: hallulla } })).currentStock).toBe(10)

    const list = await request(app).get('/api/v1/orders').set(auth(rosa.token))
    expect(list.body.items[0]).toMatchObject({ orderCode: '#0293', channel: 'web', status: 'nuevo', customerName: 'Juan Pérez' })

    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'order.create' } })
    expect(audit).toMatchObject({ actorId: null, storeId: rosa.storeId, entityId: saved.id })
    expect(audit.newValue).toEqual({ orderCode: '#0293', status: 'nuevo', channel: 'web', totalClp: 6_000, lines: 2 })
    expect(audit.correlationId).toBe(res.headers['x-correlation-id'])
    expect(JSON.stringify(audit)).not.toMatch(/Juan|8765|correo/)
  })

  it('producto sin publicar, ajeno o inexistente 422 en su línea; sin stock 409; nada se crea (criterio 4)', async () => {
    const app = build()
    const rosa = await owner(app)
    const other = await owner(app, 'pedro@verduleria.cl', 'Verdulería El Huerto')
    const hallulla = await product(app, rosa.token, { name: 'Hallulla', stock: 3 })
    const hidden = await product(app, rosa.token, { name: 'Torta', published: false })
    const foreign = await product(app, other.token, { name: 'Lechuga' })

    const unavailable = await order(app, rosa.slug, {
      ...customer,
      items: [
        { productId: hallulla, quantity: 1 },
        { productId: hidden, quantity: 1 },
        { productId: foreign, quantity: 1 },
        { productId: '33333333-3333-4333-8333-333333333333', quantity: 1 },
      ],
    })
    expect(unavailable.status).toBe(422)
    expect(unavailable.body.errors).toEqual(
      [1, 2, 3].map((index) => ({ path: `items.${index}.productId`, message: 'Este producto ya no está disponible.', code: 'custom' })),
    )

    const shortage = await order(app, rosa.slug, { ...customer, items: [{ productId: hallulla, quantity: 5 }] })
    expect(shortage.status).toBe(409)
    expect(shortage.body.errors).toEqual([
      { path: 'items.0.quantity', message: 'Solo quedan 3 unidades de Hallulla; el pedido lleva 5.', code: 'custom' },
    ])
    expect(await prisma.order.count()).toBe(0)
    expect(await prisma.auditLog.count({ where: { action: 'order.create' } })).toBe(0)
  })

  it('sin celular, con uno no válido o con campos de más es 422 (criterio 5)', async () => {
    const app = build()
    const rosa = await owner(app)
    const hallulla = await product(app, rosa.token, { name: 'Hallulla' })
    const items = [{ productId: hallulla, quantity: 1 }]

    const noPhone = await order(app, rosa.slug, { customerName: 'Juan Pérez', items })
    expect(noPhone.status).toBe(422)
    expect(noPhone.body.errors).toEqual([{ path: 'customerPhone', message: 'Ingresa tu celular.', code: 'invalid_type' }])
    expect((await order(app, rosa.slug, { ...customer, customerPhone: '12345', items })).status).toBe(422)
    expect((await order(app, rosa.slug, { ...customer, items, channel: 'tienda_fisica' })).status).toBe(422)
    expect((await order(app, rosa.slug, { ...customer, items, totalClp: 1 })).status).toBe(422)
    expect(await prisma.order.count()).toBe(0)
  })

  it('el campo trampa con texto es 400 y no crea nada; más de 10 pedidos por hora desde una IP es 429 (criterio 6)', async () => {
    const app = build({ windowMs: 60 * 60 * 1000, limit: 2 })
    const rosa = await owner(app)
    const hallulla = await product(app, rosa.token, { name: 'Hallulla' })
    const body = { ...customer, items: [{ productId: hallulla, quantity: 1 }] }

    const trap = await order(app, rosa.slug, { ...body, website: 'https://spam.example' })
    expect(trap.status).toBe(400)
    expect(trap.body.detail).toBe('No pudimos registrar el pedido.')
    expect(await prisma.order.count()).toBe(0)

    expect((await order(app, rosa.slug, body)).status).toBe(201)
    const blocked = await order(app, rosa.slug, body)
    expect(blocked.status).toBe(429)
    expect(await prisma.order.count()).toBe(1)
    // La vitrina se sigue viendo: el límite estricto es solo para pedir.
    expect((await request(app).get(`/api/v1/storefront/${rosa.slug}`)).status).toBe(200)
  })

  it('un pedido web y uno manual simultáneos reciben códigos distintos (criterio 7)', async () => {
    const app = build()
    const rosa = await owner(app)
    const hallulla = await product(app, rosa.token, { name: 'Hallulla', stock: 100 })
    const items = [{ productId: hallulla, quantity: 1 }]

    const results = await Promise.all([
      order(app, rosa.slug, { ...customer, items }),
      order(app, rosa.slug, { ...customer, items }),
      request(app).post('/api/v1/orders').set(auth(rosa.token)).send({ customerName: 'Ana', channel: 'whatsapp', items }),
      request(app).post('/api/v1/orders').set(auth(rosa.token)).send({ customerName: 'Luis', channel: 'tienda_fisica', items }),
    ])
    expect(results.map((res) => res.status)).toEqual([201, 201, 201, 201])
    const codes = (await prisma.order.findMany({ select: { orderCode: true } })).map((row) => row.orderCode).sort()
    expect(codes).toEqual(['#0001', '#0002', '#0003', '#0004'])
  })

  it('el pedido manual sigue igual tras compartir la función (sin publicar se puede pedir a mano)', async () => {
    const app = build()
    const rosa = await owner(app)
    const hidden = await product(app, rosa.token, { name: 'Torta', published: false, priceClp: 9_000 })
    const res = await request(app)
      .post('/api/v1/orders')
      .set(auth(rosa.token))
      .send({ customerName: 'Ana', channel: 'tienda_fisica', items: [{ productId: hidden, quantity: 1 }] })
    expect(res.status).toBe(201)
    expect(res.body.order).toMatchObject({ orderCode: '#0001', channel: 'tienda_fisica', totalClp: 9_000 })
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'order.create' } })
    expect(audit.actorId).not.toBeNull()
  })
})
