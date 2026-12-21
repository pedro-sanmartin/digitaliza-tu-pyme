import bcrypt from 'bcrypt'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { buildOpenApiDocument } from '../../src/shared/openapi/document.js'
import { captureLogger, testEnv } from '../helpers.js'

/**
 * Spec 5A-1, criterio 1: matriz de acceso de TODAS las rutas del OpenAPI con tres actores (tienda A, tienda B y
 * soporte). Sin sesión → 401; rol equivocado → 403; recursos de la otra tienda → 404 sin cambios en la BD; y
 * ninguna respuesta de A trae datos de B. Una ruta nueva sin clasificar hace fallar la prueba.
 */

const prisma = createPrisma(process.env.DATABASE_URL ?? '')
const app = createApp({
  env: testEnv(),
  logger: captureLogger().logger,
  prisma,
  rateLimit: { windowMs: 60_000, limit: 100_000 },
})
const PASSWORD = 'pan amasado de la casa'
const auth = (token: string) => ({ authorization: `Bearer ${token}` })

/** Lo que identifica a la tienda B: si aparece en una respuesta de A, hay una fuga. */
const B_MARKERS = ['Tienda Beta Secreta', 'Producto Beta Secreto', 'Categoría Beta', 'Cliente Beta', 'beta@tienda.cl', 'Ticket Beta'] as const

interface Shop {
  token: string
  storeId: string
  slug: string
  productId: string
  spareProductId: string
  categoryId: number
  orderId: string
  ticketId: string
}

async function shop(prefix: 'alfa' | 'beta', label: string): Promise<Shop> {
  const register = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: `${label} Dueña`, email: `${prefix}@tienda.cl`, password: PASSWORD, acceptPrivacy: true })
  expect(register.status).toBe(201)
  const token = register.body.accessToken as string
  const store = await request(app).post('/api/v1/stores').set(auth(token)).send({ name: `Tienda ${label}`, category: 'otro', whatsapp: '9 1234 5678' })
  expect(store.status).toBe(201)
  await prisma.store.update({ where: { id: store.body.store.id }, data: { onboardingStatus: 'completo', paymentMethods: ['efectivo'] } })
  const category = await request(app).post('/api/v1/categories').set(auth(token)).send({ name: `Categoría ${label}` })
  expect(category.status).toBe(201)
  const product = await request(app)
    .post('/api/v1/products')
    .set(auth(token))
    .send({ name: `Producto ${label}`, priceClp: 1500, stock: 10, published: true, categoryId: category.body.category.id })
  expect(product.status).toBe(201)
  const spare = await request(app).post('/api/v1/products').set(auth(token)).send({ name: `Repuesto ${label}`, priceClp: 900, stock: 1 })
  expect(spare.status).toBe(201)
  const order = await request(app)
    .post('/api/v1/orders')
    .set(auth(token))
    .send({
      customerName: `Cliente ${prefix === 'beta' ? 'Beta' : 'Alfa'}`,
      customerPhone: '9 8765 4321',
      customerEmail: `${prefix}@tienda.cl`,
      channel: 'whatsapp',
      items: [{ productId: product.body.product.id, quantity: 1 }],
    })
  expect(order.status).toBe(201)
  const ticket = await request(app)
    .post('/api/v1/support/tickets')
    .set(auth(token))
    .send({ subject: `Ticket ${prefix === 'beta' ? 'Beta' : 'Alfa'}`, category: 'otro', description: 'Necesito ayuda con mi tienda.' })
  expect(ticket.status).toBe(201)
  return {
    token,
    storeId: store.body.store.id as string,
    slug: store.body.store.slug as string,
    productId: product.body.product.id as string,
    spareProductId: spare.body.product.id as string,
    categoryId: category.body.category.id as number,
    orderId: order.body.order.id as string,
    ticketId: ticket.body.ticket.id as string,
  }
}

/** Todo lo de la tienda B que una petición de A podría cambiar. */
async function snapshotOf(storeId: string): Promise<string> {
  const [store, products, categories, inventory, movements, orders, tickets, subscriptions, payments] = await Promise.all([
    prisma.store.findUniqueOrThrow({ where: { id: storeId } }),
    prisma.product.findMany({ where: { storeId }, orderBy: { id: 'asc' } }),
    prisma.category.findMany({ where: { storeId }, orderBy: { id: 'asc' } }),
    prisma.inventory.findMany({ where: { product: { storeId } }, orderBy: { productId: 'asc' } }),
    prisma.inventoryMovement.count({ where: { inventory: { product: { storeId } } } }),
    prisma.order.findMany({ where: { storeId }, include: { items: true }, orderBy: { id: 'asc' } }),
    prisma.supportTicket.findMany({ where: { storeId }, orderBy: { id: 'asc' } }),
    prisma.subscription.findMany({ where: { storeId }, orderBy: { id: 'asc' } }),
    prisma.payment.count({ where: { storeId } }),
  ])
  return JSON.stringify({ store, products, categories, inventory, movements, orders, tickets, subscriptions, payments })
}

type Method = 'get' | 'post' | 'patch' | 'delete'
interface Req {
  path: string
  body?: Record<string, unknown>
}
type Rule =
  /** Sin sesión, por diseño (login, vitrina, retornos y webhook de las pasarelas, planes, salud). */
  | { access: 'public' }
  /** Solo `admin_tienda`, sobre su propia tienda. `foreign`: la misma petición con un recurso de la otra tienda. */
  | { access: 'owner'; sample: (a: Shop) => Req; foreign?: (b: Shop) => Req; own?: (a: Shop) => Req }
  /** Solo `admin_plataforma`. */
  | { access: 'admin'; sample: (a: Shop) => Req }

const same = (path: string, body?: Record<string, unknown>) => () => ({ path, ...(body && { body }) })
const productPatch = { name: 'Nombre cambiado' }
const restock = { quantity: 1 }
const adjust = { stock: 3, reason: 'Conteo' }
const minimum = { minimumStock: 2 }

/** Cada ruta del OpenAPI con su regla. Las claves son `MÉTODO /ruta` tal como las publica el documento. */
const MATRIX: Record<string, Rule> = {
  'GET /health/live': { access: 'public' },
  'GET /health/ready': { access: 'public' },
  'POST /api/v1/auth/register': { access: 'public' },
  'POST /api/v1/auth/login': { access: 'public' },
  'POST /api/v1/auth/refresh': { access: 'public' },
  'POST /api/v1/auth/logout': { access: 'public' },
  // Cualquier rol con sesión (cada uno ve solo su usuario).
  'GET /api/v1/auth/me': { access: 'public' },
  'POST /api/v1/stores': { access: 'owner', sample: same('/api/v1/stores', { name: 'Otra', category: 'otro', whatsapp: '9 1234 5678' }) },
  'GET /api/v1/stores/me': { access: 'owner', sample: same('/api/v1/stores/me') },
  'PATCH /api/v1/stores/me': { access: 'owner', sample: same('/api/v1/stores/me', { name: 'Otra' }) },
  'PATCH /api/v1/stores/me/onboarding/{step}': { access: 'owner', sample: same('/api/v1/stores/me/onboarding/2', { complete: false }) },
  'GET /api/v1/stores/slug-availability': { access: 'owner', sample: same('/api/v1/stores/slug-availability?slug=una-tienda') },
  'GET /api/v1/products': { access: 'owner', sample: same('/api/v1/products') },
  'POST /api/v1/products': { access: 'owner', sample: same('/api/v1/products', { name: 'Nuevo', priceClp: 100, stock: 1 }) },
  'GET /api/v1/products/{id}': {
    access: 'owner',
    sample: (a) => ({ path: `/api/v1/products/${a.productId}` }),
    own: (a) => ({ path: `/api/v1/products/${a.productId}` }),
    foreign: (b) => ({ path: `/api/v1/products/${b.productId}` }),
  },
  'PATCH /api/v1/products/{id}': {
    access: 'owner',
    sample: (a) => ({ path: `/api/v1/products/${a.productId}`, body: productPatch }),
    own: (a) => ({ path: `/api/v1/products/${a.productId}`, body: { name: 'Producto Alfa' } }),
    foreign: (b) => ({ path: `/api/v1/products/${b.productId}`, body: productPatch }),
  },
  'DELETE /api/v1/products/{id}': {
    access: 'owner',
    sample: (a) => ({ path: `/api/v1/products/${a.spareProductId}` }),
    foreign: (b) => ({ path: `/api/v1/products/${b.spareProductId}` }),
  },
  'GET /api/v1/categories': { access: 'owner', sample: same('/api/v1/categories') },
  'POST /api/v1/categories': { access: 'owner', sample: same('/api/v1/categories', { name: 'Nueva' }) },
  'PATCH /api/v1/categories/{id}': {
    access: 'owner',
    sample: (a) => ({ path: `/api/v1/categories/${a.categoryId}`, body: { name: 'Renombrada' } }),
    own: (a) => ({ path: `/api/v1/categories/${a.categoryId}`, body: { name: 'Categoría Alfa' } }),
    foreign: (b) => ({ path: `/api/v1/categories/${b.categoryId}`, body: { name: 'Renombrada' } }),
  },
  'DELETE /api/v1/categories/{id}': {
    access: 'owner',
    sample: (a) => ({ path: `/api/v1/categories/${a.categoryId}` }),
    foreign: (b) => ({ path: `/api/v1/categories/${b.categoryId}` }),
  },
  'POST /api/v1/uploads/signature': { access: 'owner', sample: same('/api/v1/uploads/signature', {}) },
  'GET /api/v1/inventory': { access: 'owner', sample: same('/api/v1/inventory') },
  'GET /api/v1/inventory/alerts': { access: 'owner', sample: same('/api/v1/inventory/alerts') },
  'GET /api/v1/inventory/export': { access: 'owner', sample: same('/api/v1/inventory/export') },
  'POST /api/v1/inventory/{productId}/restock': {
    access: 'owner',
    sample: (a) => ({ path: `/api/v1/inventory/${a.productId}/restock`, body: restock }),
    own: (a) => ({ path: `/api/v1/inventory/${a.productId}/restock`, body: restock }),
    foreign: (b) => ({ path: `/api/v1/inventory/${b.productId}/restock`, body: restock }),
  },
  'POST /api/v1/inventory/{productId}/adjust': {
    access: 'owner',
    sample: (a) => ({ path: `/api/v1/inventory/${a.productId}/adjust`, body: adjust }),
    own: (a) => ({ path: `/api/v1/inventory/${a.productId}/adjust`, body: { stock: 10, reason: 'Conteo' } }),
    foreign: (b) => ({ path: `/api/v1/inventory/${b.productId}/adjust`, body: adjust }),
  },
  'PATCH /api/v1/inventory/{productId}': {
    access: 'owner',
    sample: (a) => ({ path: `/api/v1/inventory/${a.productId}`, body: minimum }),
    own: (a) => ({ path: `/api/v1/inventory/${a.productId}`, body: minimum }),
    foreign: (b) => ({ path: `/api/v1/inventory/${b.productId}`, body: minimum }),
  },
  'GET /api/v1/inventory/{productId}/movements': {
    access: 'owner',
    sample: (a) => ({ path: `/api/v1/inventory/${a.productId}/movements` }),
    own: (a) => ({ path: `/api/v1/inventory/${a.productId}/movements` }),
    foreign: (b) => ({ path: `/api/v1/inventory/${b.productId}/movements` }),
  },
  'GET /api/v1/dashboard': { access: 'owner', sample: same('/api/v1/dashboard') },
  'GET /api/v1/orders': { access: 'owner', sample: same('/api/v1/orders') },
  'POST /api/v1/orders': {
    access: 'owner',
    sample: (a) => ({ path: '/api/v1/orders', body: { customerName: 'X', customerPhone: '9 1111 2222', channel: 'tienda', items: [{ productId: a.productId, quantity: 1 }] } }),
    // Un pedido de A con un producto de B no se crea.
    foreign: (b) => ({ path: '/api/v1/orders', body: { customerName: 'Intruso', customerPhone: '9 1111 2222', channel: 'tienda', items: [{ productId: b.productId, quantity: 1 }] } }),
  },
  'GET /api/v1/orders/{id}': {
    access: 'owner',
    sample: (a) => ({ path: `/api/v1/orders/${a.orderId}` }),
    own: (a) => ({ path: `/api/v1/orders/${a.orderId}` }),
    foreign: (b) => ({ path: `/api/v1/orders/${b.orderId}` }),
  },
  'PATCH /api/v1/orders/{id}/status': {
    access: 'owner',
    sample: (a) => ({ path: `/api/v1/orders/${a.orderId}/status`, body: { status: 'en_preparacion' } }),
    foreign: (b) => ({ path: `/api/v1/orders/${b.orderId}/status`, body: { status: 'en_preparacion' } }),
  },
  'GET /api/v1/reports/sales': { access: 'owner', sample: same('/api/v1/reports/sales') },
  'GET /api/v1/reports/sales.csv': { access: 'owner', sample: same('/api/v1/reports/sales.csv') },
  'GET /api/v1/plans': { access: 'public' },
  'GET /api/v1/subscriptions/me': { access: 'owner', sample: same('/api/v1/subscriptions/me') },
  'POST /api/v1/payments/webpay': { access: 'owner', sample: same('/api/v1/payments/webpay', { months: 1 }) },
  'GET /api/v1/payments/webpay/return': { access: 'public' },
  'POST /api/v1/payments/webpay/return': { access: 'public' },
  'POST /api/v1/payments/mercadopago': { access: 'owner', sample: same('/api/v1/payments/mercadopago', { months: 1 }) },
  'GET /api/v1/payments/mercadopago/return': { access: 'public' },
  'POST /api/v1/payments/mercadopago/webhook': { access: 'public' },
  'GET /api/v1/payments': { access: 'owner', sample: same('/api/v1/payments') },
  'PATCH /api/v1/account/me': { access: 'owner', sample: same('/api/v1/account/me', { name: 'Otra Persona' }) },
  'DELETE /api/v1/account/me': { access: 'owner', sample: same('/api/v1/account/me', { password: 'x', confirmation: 'ELIMINAR' }) },
  'GET /api/v1/account/export': { access: 'owner', sample: same('/api/v1/account/export') },
  'POST /api/v1/support/tickets': { access: 'owner', sample: same('/api/v1/support/tickets', { subject: 'Ayuda', category: 'otro', description: 'Necesito ayuda.' }) },
  'GET /api/v1/support/tickets': { access: 'owner', sample: same('/api/v1/support/tickets') },
  'GET /api/v1/nps/me': { access: 'owner', sample: same('/api/v1/nps/me') },
  'POST /api/v1/nps': { access: 'owner', sample: same('/api/v1/nps', { score: 9 }) },
  'GET /api/v1/admin/support/tickets': { access: 'admin', sample: same('/api/v1/admin/support/tickets') },
  'PATCH /api/v1/admin/support/tickets/{id}': {
    access: 'admin',
    sample: (a) => ({ path: `/api/v1/admin/support/tickets/${a.ticketId}`, body: { status: 'en_curso' } }),
  },
  'GET /api/v1/admin/nps': { access: 'admin', sample: same('/api/v1/admin/nps') },
  'GET /api/v1/storefront/{slug}': { access: 'public' },
  'POST /api/v1/storefront/{slug}/orders': { access: 'public' },
}

function send(method: Method, req: Req, token?: string) {
  let call = request(app)[method](req.path)
  if (token) call = call.set(auth(token))
  return req.body ? call.send(req.body) : call
}

const routeOf = (key: string): { method: Method; template: string } => {
  const [method, template] = key.split(' ') as [string, string]
  return { method: method.toLowerCase() as Method, template }
}

let a: Shop
let b: Shop
let agentToken: string

beforeAll(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "pagos", "ejecuciones_job", "auditoria", "sesiones", "detalle_ventas", "ventas", "movimientos_inventario", "inventarios", "productos", "categorias", "suscripciones", "tickets_soporte", "encuestas_nps", "tiendas", "usuarios" RESTART IDENTITY CASCADE',
  )
  a = await shop('alfa', 'Alfa')
  b = await shop('beta', 'Beta Secreta')
  // Nombres de B que no deben filtrarse.
  await prisma.product.update({ where: { id: b.productId }, data: { name: 'Producto Beta Secreto' } })
  await prisma.category.update({ where: { id: b.categoryId }, data: { name: 'Categoría Beta' } })
  await prisma.user.create({
    data: {
      name: 'Soporte',
      email: 'soporte@plataforma.cl',
      passwordHash: await bcrypt.hash(PASSWORD, 4),
      role: 'admin_plataforma',
      privacyConsent: true,
      privacyConsentAt: new Date(),
    },
  })
  const login = await request(app).post('/api/v1/auth/login').send({ email: 'soporte@plataforma.cl', password: PASSWORD })
  agentToken = login.body.accessToken as string
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe('matriz de acceso (spec 5A-1, criterio 1)', () => {
  it('clasifica todas las rutas del OpenAPI, sin sobrantes', () => {
    const documented = Object.entries(buildOpenApiDocument().paths ?? {}).flatMap(([path, item]) =>
      Object.keys(item ?? {})
        .filter((method) => ['get', 'post', 'patch', 'put', 'delete'].includes(method))
        .map((method) => `${method.toUpperCase()} ${path}`),
    )
    expect(new Set(Object.keys(MATRIX))).toEqual(new Set(documented))
  })

  const privateRoutes = Object.entries(MATRIX).filter(([, rule]) => rule.access !== 'public')

  it.each(privateRoutes)('%s: sin sesión responde 401', async (key, rule) => {
    if (rule.access === 'public') return
    const { method } = routeOf(key)
    expect((await send(method, rule.sample(a))).status).toBe(401)
  })

  it.each(privateRoutes)('%s: con el rol equivocado responde 403', async (key, rule) => {
    if (rule.access === 'public') return
    const { method } = routeOf(key)
    const wrongRole = rule.access === 'admin' ? a.token : agentToken
    expect((await send(method, rule.sample(a), wrongRole)).status).toBe(403)
  })

  const foreignRoutes = Object.entries(MATRIX).filter(([, rule]) => rule.access === 'owner' && rule.foreign)

  it.each(foreignRoutes)('%s: con un recurso de la otra tienda no encuentra nada y no cambia nada', async (key, rule) => {
    if (rule.access !== 'owner' || !rule.foreign) return
    const { method } = routeOf(key)
    const before = await snapshotOf(b.storeId)
    const res = await send(method, rule.foreign(b), a.token)
    expect([404, 422], `${key} → ${res.status}`).toContain(res.status)
    if (key !== 'POST /api/v1/orders') expect(res.status).toBe(404)
    expect(JSON.stringify(res.body)).not.toMatch(/Beta Secret/)
    expect(await snapshotOf(b.storeId)).toBe(before)
    // Control: la misma petición sobre lo propio sí se encuentra (el 404 no viene de la validación).
    if (rule.own) expect((await send(method, rule.own(a), a.token)).status).not.toBe(404)
  })

  it('A no ve datos de B en ninguna lectura propia ni en las descargas', async () => {
    const reads = Object.entries(MATRIX).filter(([key, rule]) => rule.access === 'owner' && key.startsWith('GET '))
    expect(reads.length).toBeGreaterThan(15)
    for (const [key, rule] of reads) {
      if (rule.access !== 'owner') continue
      const res = await send('get', rule.sample(a), a.token)
      // El CSV de ventas es del Plan Emprendedor: en el gratuito responde 403 (spec 3C-2), sin datos.
      if (key === 'GET /api/v1/reports/sales.csv') expect(res.status, key).toBe(403)
      else expect(res.status, key).toBeLessThan(400)
      const text = res.text || JSON.stringify(res.body)
      for (const marker of B_MARKERS) expect(text, `${key} filtra "${marker}"`).not.toContain(marker)
    }
    const me = await request(app).get('/api/v1/auth/me').set(auth(a.token))
    expect(JSON.stringify(me.body)).not.toContain('beta@tienda.cl')
  })

  it('la vitrina de B no acepta un pedido con un producto de A', async () => {
    const before = await snapshotOf(b.storeId)
    const res = await request(app)
      .post(`/api/v1/storefront/${b.slug}/orders`)
      .send({ customerName: 'Juan Pérez', customerPhone: '9 8765 4321', items: [{ productId: a.productId, quantity: 1 }] })
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
    expect(await snapshotOf(b.storeId)).toBe(before)
  })

  it('el soporte ve la bandeja de todas las tiendas, pero no las pantallas de una tienda', async () => {
    const inbox = await request(app).get('/api/v1/admin/support/tickets?estado=todos').set(auth(agentToken))
    expect(inbox.status).toBe(200)
    expect(inbox.body.tickets.map((ticket: { id: string }) => ticket.id).sort()).toEqual([a.ticketId, b.ticketId].sort())
    expect((await request(app).get('/api/v1/products').set(auth(agentToken))).status).toBe(403)
  })
})
