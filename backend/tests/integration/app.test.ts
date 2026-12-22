import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { createApp, type AppDeps } from '../../src/app.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import type { ErrorContext } from '../../src/shared/observability/error-reporter.js'
import { captureLogger, testEnv } from '../helpers.js'

const prisma = createPrisma(process.env.DATABASE_URL ?? '')
/** Puerto 1: nadie escucha, la conexión se rechaza al instante (BD caída). */
const prismaDown = createPrisma('postgresql://postgres:postgres@127.0.0.1:1/digitalizatupyme_test')

afterAll(async () => {
  await Promise.all([prisma.$disconnect(), prismaDown.$disconnect()])
})

const EchoSchema = z.object({ email: z.email('Correo inválido'), priceClp: z.int().min(0, 'Debe ser 0 o más') })

function build(overrides: Partial<AppDeps> = {}) {
  const log = captureLogger()
  const app = createApp({
    env: testEnv(),
    logger: log.logger,
    prisma,
    mountApiRoutes: (api) => {
      api.post('/test/echo', (req, res) => {
        res.json(EchoSchema.parse(req.body))
      })
      api.get('/test/boom', () => {
        throw new Error('fallo interno con detalle privado')
      })
      api.get('/test/boom/:id', () => {
        throw new Error('fallo con id')
      })
    },
    ...overrides,
  })
  return { app, log }
}

const PROBLEM = /^application\/problem\+json/

describe('health (criterio 3)', () => {
  it('GET /health/live → 200 sin tocar la BD', async () => {
    const { app } = build({ pingDatabase: () => Promise.reject(new Error('no debería llamarse')) })
    const res = await request(app).get('/health/live')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok' })
    expect(res.headers['cache-control']).toBe('no-store')
  })

  it('GET /health/ready → 200 con la BD arriba', async () => {
    const res = await request(build().app).get('/health/ready')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok', db: 'ok' })
  })

  it('GET /health/ready → 503 problem+json con la BD caída', async () => {
    const { app } = build({ pingDatabase: () => prismaDown.$queryRaw`SELECT 1` })
    const res = await request(app).get('/health/ready')
    expect(res.status).toBe(503)
    expect(res.headers['content-type']).toMatch(PROBLEM)
    expect(res.body).toMatchObject({ status: 503, title: 'Servicio no disponible', instance: '/health/ready' })
    expect(JSON.stringify(res.body)).not.toMatch(/127\.0\.0\.1|ECONNREFUSED|postgres/)
  })

  it('el 503 queda en el log como warn, sin un error sintético', async () => {
    const { app, log } = build({ pingDatabase: () => Promise.reject(new Error('caída')) })
    await request(app).get('/health/ready')
    const line = log.lines().find((entry) => entry.res !== undefined)
    expect(line).toMatchObject({ level: 40, res: { statusCode: 503 } })
    expect(line).not.toHaveProperty('err')
  })

  it('GET /health/ready → 503 si la BD tarda más de 2 s', async () => {
    const { app } = build({ pingDatabase: () => new Promise((resolve) => setTimeout(resolve, 5_000)) })
    const started = Date.now()
    const res = await request(app).get('/health/ready')
    expect(res.status).toBe(503)
    expect(Date.now() - started).toBeLessThan(3_000)
  })
})

describe('errores RFC 7807 (criterios 4 y 5)', () => {
  it('ruta inexistente → 404 problem+json', async () => {
    const res = await request(build().app).get('/no-existe?x=1')
    expect(res.status).toBe(404)
    expect(res.headers['content-type']).toMatch(PROBLEM)
    expect(res.body).toMatchObject({ type: 'about:blank', status: 404, instance: '/no-existe' })
    expect(res.body.correlationId).toBe(res.headers['x-correlation-id'])
  })

  it('body inválido según zod → 422 con errors[]', async () => {
    const res = await request(build().app).post('/api/v1/test/echo').send({ email: 'no-es-correo', priceClp: -5 })
    expect(res.status).toBe(422)
    expect(res.headers['content-type']).toMatch(PROBLEM)
    expect(res.body.errors).toEqual([
      { path: 'email', message: 'Correo inválido', code: 'invalid_format' },
      { path: 'priceClp', message: 'Debe ser 0 o más', code: 'too_small' },
    ])
  })

  it('body válido pasa la validación', async () => {
    const res = await request(build().app).post('/api/v1/test/echo').send({ email: 'ana@pyme.cl', priceClp: 9990 })
    expect(res.status).toBe(200)
  })

  it('JSON mal formado → 400', async () => {
    const res = await request(build().app).post('/api/v1/test/echo').set('content-type', 'application/json').send('{"email":')
    expect(res.status).toBe(400)
    expect(res.headers['content-type']).toMatch(PROBLEM)
    expect(res.body.detail).toBe('El cuerpo de la solicitud no es un JSON válido.')
  })

  it('body > 1 MB → 413', async () => {
    const res = await request(build().app)
      .post('/api/v1/test/echo')
      .set('content-type', 'application/json')
      .send(JSON.stringify({ email: 'a@b.cl', relleno: 'x'.repeat(1_100_000) }))
    expect(res.status).toBe(413)
    expect(res.headers['content-type']).toMatch(PROBLEM)
  })

  it('error no controlado → 500 sin stack, registrado con el mismo correlationId', async () => {
    const { app, log } = build()
    const res = await request(app).get('/api/v1/test/boom').set('x-correlation-id', 'prueba-500-0001')
    expect(res.status).toBe(500)
    expect(res.headers['content-type']).toMatch(PROBLEM)
    expect(res.body).toMatchObject({ status: 500, correlationId: 'prueba-500-0001' })
    expect(JSON.stringify(res.body)).not.toMatch(/stack|fallo interno|at .*\.ts/)

    const errorLine = log.lines().find((line) => line.level === 50)
    expect(errorLine).toMatchObject({ correlationId: 'prueba-500-0001', res: { statusCode: 500 } })
    expect(errorLine?.err).toMatchObject({ message: 'fallo interno con detalle privado' })
  })

  it('Sentry (5B-1): reporta solo los 500, con ruta y correlationId, y nunca los 4xx', async () => {
    const reported: { message: string; context: ErrorContext }[] = []
    const { app } = build({ reportError: (error, context) => reported.push({ message: error.message, context }) })

    await request(app).get('/api/v1/test/boom').set('x-correlation-id', 'prueba-sentry-0001')
    await request(app).post('/api/v1/test/echo').send({ email: 'no-es-correo', priceClp: -1 })
    await request(app).get('/api/v1/no-existe')
    await request(app).get('/api/v1/test/boom/0b6f2f0e-6c1e-4a8e-9a43-2d9b8c1f7a10?token=secreto')

    expect(reported).toEqual([
      {
        message: 'fallo interno con detalle privado',
        context: { method: 'GET', route: '/api/v1/test/boom', requestId: 'prueba-sentry-0001' },
      },
      { message: 'fallo con id', context: expect.objectContaining({ method: 'GET', route: '/api/v1/test/boom/:id' }) },
    ])
  })
})

describe('cabeceras y logs (criterios 6 y 9)', () => {
  it('cabeceras de seguridad, sin x-powered-by', async () => {
    const res = await request(build().app).get('/health/live')
    expect(res.headers['x-powered-by']).toBeUndefined()
    expect(res.headers['content-security-policy']).toBe("default-src 'none';frame-ancestors 'none'")
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['strict-transport-security']).toBeDefined()
    expect(res.headers['cross-origin-resource-policy']).toBe('same-origin')
  })

  it('eco del correlation ID válido y reemplazo del inválido', async () => {
    const { app } = build()
    const ok = await request(app).get('/health/live').set('x-correlation-id', 'frontend-abc-123')
    expect(ok.headers['x-correlation-id']).toBe('frontend-abc-123')
    const bad = await request(app).get('/health/live').set('x-correlation-id', 'mal id')
    expect(bad.headers['x-correlation-id']).not.toBe('mal id')
  })

  it('el log de la petición no incluye authorization, cookies ni el body', async () => {
    const { app, log } = build()
    await request(app)
      .post('/api/v1/test/echo')
      .set('authorization', 'Bearer token-super-privado')
      .set('cookie', 'sid=cookie-privada')
      .send({ email: 'ana@pyme.cl', priceClp: 1, password: 'Clave-Privada-1' })
    const raw = log.raw()
    expect(raw).toContain('"url":"/api/v1/test/echo"')
    expect(raw).not.toMatch(/token-super-privado|cookie-privada|Clave-Privada-1/)
  })
})

describe('rate limit y CORS', () => {
  it('supera el límite → 429 problem+json', async () => {
    const { app } = build({ rateLimit: { windowMs: 60_000, limit: 2 } })
    await request(app).get('/health/live')
    await request(app).get('/health/live')
    const res = await request(app).get('/health/live')
    expect(res.status).toBe(429)
    expect(res.headers['content-type']).toMatch(PROBLEM)
    expect(res.headers['ratelimit-policy']).toBeDefined()
  })

  it('CORS solo si CORS_ORIGIN está definido', async () => {
    const without = await request(build().app).get('/health/live').set('origin', 'http://localhost:5173')
    expect(without.headers['access-control-allow-origin']).toBeUndefined()

    const { app } = build({ env: testEnv({ CORS_ORIGIN: 'http://localhost:5173' }) })
    const res = await request(app).get('/health/live').set('origin', 'http://localhost:5173')
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173')
  })
})

describe('OpenAPI (criterio 8)', () => {
  it('en desarrollo sirve Swagger UI y el documento', async () => {
    const { app } = build({ env: testEnv({ NODE_ENV: 'development' }) })
    const ui = await request(app).get('/api/v1/docs/')
    expect(ui.status).toBe(200)
    expect(ui.headers['content-type']).toMatch(/text\/html/)

    const doc = await request(app).get('/api/v1/docs/openapi.json')
    expect(doc.status).toBe(200)
    expect(Object.keys(doc.body.paths)).toEqual([
      '/health/live',
      '/health/ready',
      '/api/v1/auth/register',
      '/api/v1/auth/login',
      '/api/v1/auth/refresh',
      '/api/v1/auth/logout',
      '/api/v1/auth/me',
      '/api/v1/stores',
      '/api/v1/stores/me',
      '/api/v1/stores/me/onboarding/{step}',
      '/api/v1/stores/slug-availability',
      '/api/v1/products',
      '/api/v1/products/{id}',
      '/api/v1/categories',
      '/api/v1/categories/{id}',
      '/api/v1/uploads/signature',
      '/api/v1/inventory',
      '/api/v1/inventory/alerts',
      '/api/v1/inventory/export',
      '/api/v1/inventory/{productId}/restock',
      '/api/v1/inventory/{productId}/adjust',
      '/api/v1/inventory/{productId}',
      '/api/v1/inventory/{productId}/movements',
      '/api/v1/dashboard',
      '/api/v1/orders',
      '/api/v1/orders/{id}',
      '/api/v1/orders/{id}/status',
      '/api/v1/reports/sales',
      '/api/v1/reports/sales.csv',
      '/api/v1/plans',
      '/api/v1/subscriptions/me',
      '/api/v1/payments/webpay',
      '/api/v1/payments/webpay/return',
      '/api/v1/payments/mercadopago',
      '/api/v1/payments/mercadopago/return',
      '/api/v1/payments/mercadopago/webhook',
      '/api/v1/payments',
      '/api/v1/account/me',
      '/api/v1/account/export',
      '/api/v1/support/tickets',
      '/api/v1/nps/me',
      '/api/v1/nps',
      '/api/v1/admin/support/tickets',
      '/api/v1/admin/support/tickets/{id}',
      '/api/v1/admin/nps',
      '/api/v1/storefront/{slug}',
      '/api/v1/storefront/{slug}/orders',
    ])
    expect(Object.keys(doc.body.components.schemas)).toEqual(
      expect.arrayContaining([
        'Problem', 'RegisterBody', 'LoginBody', 'AuthResponse', 'User', 'Store', 'CreateStoreBody', 'Product',
        'ProductList', 'ProductListItem', 'UpdateProductBody', 'Category', 'CategoryList', 'UploadSignature',
        'InventoryList', 'InventoryItem', 'InventoryAlerts', 'InventoryMovements', 'RestockBody', 'AdjustBody',
        'Dashboard', 'DashboardOrder', 'OrderList', 'OrderListItem', 'OrderSummary', 'OrderDetail', 'OrderResponse',
        'CreateOrderBody', 'OrderStatusBody', 'SalesReport', 'Plan', 'Plans', 'MySubscription',
        'StartPaymentBody', 'WebpayStart', 'MercadoPagoStart', 'MercadoPagoWebhook', 'Payment', 'Payments', 'Storefront', 'StorefrontOrderBody', 'StorefrontOrder',
        'UpdateStoreBody', 'UpdateAccountBody', 'DeleteAccountBody', 'AccountExport', 'CreateTicketBody', 'Ticket', 'Tickets',
        'InboxTicket', 'SupportInbox', 'UpdateTicketBody', 'NpsStatus', 'NpsBody', 'NpsSummary',
      ]),
    )
    expect(doc.body.components.securitySchemes).toHaveProperty('bearerAuth')
    // Vitrina pública (spec 3B-1): sin bearerAuth.
    expect(doc.body.paths['/api/v1/storefront/{slug}'].get.security).toEqual([])
    expect(doc.body.paths['/api/v1/storefront/{slug}/orders'].post.security).toEqual([])
    // Planes (spec 4A-1): la lista es pública; la suscripción, con sesión.
    expect(doc.body.paths['/api/v1/plans'].get.security).toEqual([])
    expect(doc.body.paths['/api/v1/subscriptions/me'].get.security).toEqual([{ bearerAuth: [] }])
    // Pagos (spec 4B-1): el retorno de WebPay es público; crear y listar, con sesión.
    expect(doc.body.paths['/api/v1/payments/webpay/return'].get.security).toEqual([])
    expect(doc.body.paths['/api/v1/payments/webpay/return'].post.security).toEqual([])
    expect(doc.body.paths['/api/v1/payments/webpay'].post.security).toEqual([{ bearerAuth: [] }])
    expect(doc.body.paths['/api/v1/payments'].get.security).toEqual([{ bearerAuth: [] }])
    // Mercado Pago (spec 4C-1): retorno y webhook públicos (el webhook se valida por firma).
    expect(doc.body.paths['/api/v1/payments/mercadopago'].post.security).toEqual([{ bearerAuth: [] }])
    expect(doc.body.paths['/api/v1/payments/mercadopago/return'].get.security).toEqual([])
    expect(doc.body.paths['/api/v1/payments/mercadopago/webhook'].post.security).toEqual([])
    expect(doc.body.paths['/api/v1/stores/me'].patch.security).toEqual([{ bearerAuth: [] }])
    expect(doc.body.paths['/api/v1/admin/support/tickets/{id}'].patch.security).toEqual([{ bearerAuth: [] }])
  })

  it.each(['production', 'test'] as const)('en %s responde 404', async (NODE_ENV) => {
    const { app } = build({ env: testEnv({ NODE_ENV }) })
    expect((await request(app).get('/api/v1/docs/')).status).toBe(404)
    expect((await request(app).get('/api/v1/docs/openapi.json')).status).toBe(404)
  })
})
