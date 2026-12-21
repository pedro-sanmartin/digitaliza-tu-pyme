import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import { RECONCILE_PAYMENTS_JOB, reconcilePayments } from '../../src/jobs/reconcile-payments.job.js'
import { DemoMercadoPagoGateway } from '../../src/modules/payments/demo-mercadopago.js'
import { FakeWebpayGateway } from '../../src/modules/payments/fake-webpay.js'
import { APPROVED_REASON } from '../../src/modules/payments/payments.service.js'
import { PlansService } from '../../src/modules/plans/plans.service.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { captureLogger, TEST_APP_ORIGIN, testEnv } from '../helpers.js'

/**
 * Criterios 1–4 de la spec 4B-1 contra PostgreSQL real, con la pasarela WebPay simulada (decisión 6).
 * Las tiendas no usan el slug de la demo: esta base la comparte la E2E del frontend.
 */

const prisma = createPrisma(process.env.DATABASE_URL ?? '')
afterAll(async () => {
  await prisma.$disconnect()
})

let gateway: FakeWebpayGateway
beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "pagos", "ejecuciones_job", "auditoria", "sesiones", "detalle_ventas", "ventas", "movimientos_inventario", "inventarios", "productos", "categorias", "suscripciones", "tiendas", "usuarios" RESTART IDENTITY CASCADE',
  )
  gateway = new FakeWebpayGateway(TEST_APP_ORIGIN, 'test')
})

const PASSWORD = 'pan amasado de la casa'
/** 21 de diciembre de 2026, 12:00 en Chile (UTC−3). */
const NOW = new Date('2026-12-21T15:00:00Z')
const minutesLater = (minutes: number) => () => new Date(NOW.getTime() + minutes * 60_000)
const auth = (token: string) => ({ authorization: `Bearer ${token}` })
const RETURN_URL = `${TEST_APP_ORIGIN}/api/v1/payments/webpay/return`
const account = (result: string) => `${TEST_APP_ORIGIN}/cuenta?pago=${result}#mi-plan`

function build(clock = () => NOW) {
  return createApp({
    env: testEnv(),
    logger: captureLogger().logger,
    prisma,
    clock,
    rateLimit: { windowMs: 60_000, limit: 10_000 },
    webpay: gateway,
  })
}

interface Owner {
  token: string
  userId: string
  storeId: string
}

async function owner(email = 'rosa@laespiga.cl', name = 'Panadería La Espiga'): Promise<Owner> {
  const app = build()
  const register = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Rosa Pérez', email, password: PASSWORD, acceptPrivacy: true })
  expect(register.status).toBe(201)
  const token = register.body.accessToken as string
  const store = await request(app).post('/api/v1/stores').set(auth(token)).send({ name, category: 'panaderia', whatsapp: '9 1234 5678' })
  expect(store.status).toBe(201)
  return { token, userId: register.body.user.id as string, storeId: store.body.store.id as string }
}

async function start(shop: Owner, months = 3): Promise<string> {
  const res = await request(build()).post('/api/v1/payments/webpay').set(auth(shop.token)).send({ months })
  expect(res.status).toBe(201)
  return res.body.token as string
}

const back = (query: Record<string, string>) => request(build()).get('/api/v1/payments/webpay/return').query(query)
const paymentOf = (token: string) => prisma.payment.findFirstOrThrow({ where: { externalReference: token } })
const mine = (shop: Owner) => request(build()).get('/api/v1/subscriptions/me').set(auth(shop.token))
const audits = (action: string) => prisma.auditLog.findMany({ where: { action }, orderBy: { createdAt: 'asc' } })

describe('POST /payments/webpay (criterio 1)', () => {
  it('crea la transacción por $9.990 × meses y guarda el pago pendiente con su auditoría', async () => {
    const shop = await owner()
    const res = await request(build()).post('/api/v1/payments/webpay').set(auth(shop.token)).send({ months: 3 })
    expect(res.status).toBe(201)
    expect(res.body).toEqual({ url: `${TEST_APP_ORIGIN}/api/v1/payments/webpay/simulada`, token: expect.stringMatching(/^sim_/) })

    const transaction = gateway.transaction(res.body.token as string)
    expect(transaction).toMatchObject({ amount: 29970, sessionId: shop.storeId, returnUrl: RETURN_URL })
    const payment = await paymentOf(res.body.token as string)
    expect(payment).toMatchObject({
      gateway: 'webpay',
      status: 'pendiente',
      amountClp: 29970,
      months: 3,
      storeId: shop.storeId,
      createdById: shop.userId,
      subscriptionId: null,
      reconciled: false,
      buyOrder: transaction?.buyOrder,
    })
    const [created] = await audits('payment.create')
    expect(created).toMatchObject({ entity: 'pago', entityId: payment.id, actorId: shop.userId, storeId: shop.storeId })
    expect(created?.newValue).toMatchObject({ status: 'pendiente', plan: 'emprendedor', months: 3, amountClp: 29970 })
  })

  it('el monto nunca viene del navegador', async () => {
    const shop = await owner()
    const res = await request(build()).post('/api/v1/payments/webpay').set(auth(shop.token)).send({ months: 1, amountClp: 1 })
    expect(res.status).toBe(422)
    const ok = await start(shop, 12)
    expect((await paymentOf(ok)).amountClp).toBe(119880)
  })

  it('solo 1, 3, 6 o 12 meses (422); sin sesión 401; sin tienda 409', async () => {
    const shop = await owner()
    for (const months of [0, 2, 13, 1.5, '3', null]) {
      const res = await request(build()).post('/api/v1/payments/webpay').set(auth(shop.token)).send({ months })
      expect(res.status).toBe(422)
      expect(JSON.stringify(res.body)).toContain('Elige 1, 3, 6 o 12 meses.')
    }
    expect((await request(build()).post('/api/v1/payments/webpay').send({ months: 1 })).status).toBe(401)
    const register = await request(build())
      .post('/api/v1/auth/register')
      .send({ name: 'Ana Soto', email: 'ana@sintienda.cl', password: PASSWORD, acceptPrivacy: true })
    const res = await request(build())
      .post('/api/v1/payments/webpay')
      .set(auth(register.body.accessToken as string))
      .send({ months: 1 })
    expect(res.status).toBe(409)
    expect(await prisma.payment.count()).toBe(0)
  })

  it('si WebPay no responde: 502 y no guarda nada', async () => {
    const shop = await owner()
    gateway.failNext('create')
    const res = await request(build()).post('/api/v1/payments/webpay').set(auth(shop.token)).send({ months: 1 })
    expect(res.status).toBe(502)
    expect(res.body.detail).toBe('No pudimos conectar con WebPay. Intenta de nuevo en unos minutos.')
    expect(await prisma.payment.count()).toBe(0)
  })
})

describe('retorno de WebPay (criterios 2 y 3)', () => {
  it('aprobado desde el gratuito: activa el Plan Emprendedor por los meses pagados, en una transacción y con auditoría', async () => {
    const shop = await owner()
    const token = await start(shop, 3)
    gateway.pay(token)
    const res = await back({ token_ws: token })
    expect(res.status).toBe(303)
    expect(res.headers.location).toBe(account('aprobado'))

    const payment = await paymentOf(token)
    expect(payment).toMatchObject({ status: 'aprobado', cardLast4: '6623', authorizationCode: '1213', responseCode: 0, reconciled: true })
    expect(payment.paidAt).toEqual(NOW)
    const subscription = await prisma.subscription.findUniqueOrThrow({ where: { id: payment.subscriptionId ?? '' } })
    expect(subscription).toMatchObject({ storeId: shop.storeId, status: 'activa' })

    const me = await mine(shop)
    expect(me.body.plan.code).toBe('emprendedor')
    expect(me.body.subscription).toMatchObject({ lastDay: '2027-03-21', endsAt: '2027-03-22T03:00:00.000Z' })

    const [change] = await audits('plan.change')
    expect(change).toMatchObject({ actorId: shop.userId, reason: APPROVED_REASON })
    expect(change?.newValue).toMatchObject({ plan: 'emprendedor', months: 3, renewal: false })
    const [update] = await audits('payment.update')
    expect(update).toMatchObject({ entityId: payment.id, reason: 'Retorno de WebPay' })
    expect(update?.previousValue).toEqual({ status: 'pendiente' })
    expect(update?.newValue).toMatchObject({ status: 'aprobado', source: 'retorno', cardLast4: '6623', lastDay: '2027-03-21' })
    expect(JSON.stringify(update)).not.toContain(token)
  })

  it('renovar extiende desde el término vigente', async () => {
    const shop = await owner()
    await new PlansService({ db: prisma, clock: () => NOW }).activate({ storeId: shop.storeId, months: 1, reason: 'Prueba' })
    const token = await start(shop, 1)
    gateway.pay(token)
    expect((await back({ token_ws: token })).headers.location).toBe(account('aprobado'))
    const me = await mine(shop)
    expect(me.body.subscription.lastDay).toBe('2027-02-21')
    const changes = await audits('plan.change')
    expect(changes.at(-1)?.newValue).toMatchObject({ renewal: true, months: 1 })
  })

  it('un segundo retorno con el mismo token no confirma de nuevo ni extiende dos veces, ni en paralelo', async () => {
    const shop = await owner()
    const token = await start(shop, 1)
    gateway.pay(token)
    const [a, b] = await Promise.all([back({ token_ws: token }), back({ token_ws: token })])
    expect([a.headers.location, b.headers.location]).toEqual([account('aprobado'), account('aprobado')])
    const again = await back({ token_ws: token })
    expect(again.headers.location).toBe(account('aprobado'))
    expect(await prisma.auditLog.count({ where: { action: 'plan.change' } })).toBe(1)
    expect((await mine(shop)).body.subscription.lastDay).toBe('2027-01-21')
  })

  it('rechazado por el banco: el plan no cambia', async () => {
    const shop = await owner()
    const token = await start(shop, 1)
    gateway.pay(token, 'rechazar')
    expect((await back({ token_ws: token })).headers.location).toBe(account('rechazado'))
    expect(await paymentOf(token)).toMatchObject({ status: 'rechazado', responseCode: -1, subscriptionId: null, paidAt: null })
    expect((await mine(shop)).body.plan.code).toBe('gratuito')
  })

  it('anulado en el formulario (TBK_TOKEN) o por tiempo agotado (solo TBK_ORDEN_COMPRA)', async () => {
    const shop = await owner()
    const aborted = await start(shop, 1)
    expect((await back({ TBK_TOKEN: aborted, TBK_ORDEN_COMPRA: 'x', TBK_ID_SESION: shop.storeId })).headers.location).toBe(
      account('anulado'),
    )
    const timedOut = await start(shop, 1)
    const { buyOrder } = await paymentOf(timedOut)
    expect((await back({ TBK_ORDEN_COMPRA: buyOrder ?? '', TBK_ID_SESION: shop.storeId })).headers.location).toBe(
      account('anulado'),
    )
    expect((await paymentOf(aborted)).status).toBe('anulado')
    expect((await paymentOf(timedOut)).status).toBe('anulado')
    expect((await mine(shop)).body.plan.code).toBe('gratuito')
  })

  it('error en el formulario (token_ws y TBK_TOKEN), monto distinto o token desconocido', async () => {
    const shop = await owner()
    const formError = await start(shop, 1)
    expect((await back({ token_ws: formError, TBK_TOKEN: formError })).headers.location).toBe(account('rechazado'))

    const tampered = await start(shop, 1)
    gateway.pay(tampered)
    gateway.tamperAmount(tampered, 1)
    expect((await back({ token_ws: tampered })).headers.location).toBe(account('rechazado'))

    expect((await back({ token_ws: 'desconocido' })).headers.location).toBe(account('error'))
    expect((await back({})).headers.location).toBe(account('error'))
    expect((await mine(shop)).body.plan.code).toBe('gratuito')
  })

  it('si commit falla, el pago sigue pendiente para la conciliación', async () => {
    const shop = await owner()
    const token = await start(shop, 1)
    gateway.pay(token)
    gateway.failNext('commit')
    expect((await back({ token_ws: token })).headers.location).toBe(account('pendiente'))
    expect((await paymentOf(token)).status).toBe('pendiente')
  })

  it('el retorno también llega por POST de formulario', async () => {
    const shop = await owner()
    const token = await start(shop, 1)
    gateway.pay(token)
    const res = await request(build()).post('/api/v1/payments/webpay/return').type('form').send({ token_ws: token })
    expect(res.status).toBe(303)
    expect(res.headers.location).toBe(account('aprobado'))
  })

  it('el formulario simulado vuelve al retorno igual que WebPay', async () => {
    const shop = await owner()
    const token = await start(shop, 1)
    const form = await request(build()).post('/api/v1/payments/webpay/simulada').type('form').send({ token_ws: token })
    expect(form.status).toBe(200)
    expect(form.text).toContain('WebPay simulado')
    expect(form.text).toContain('$9.990')
    const pay = await request(build()).post('/api/v1/payments/webpay/simulada/resultado').type('form').send({ token_ws: token, accion: 'aprobar' })
    expect(pay.status).toBe(303)
    expect(pay.headers.location).toBe(`${RETURN_URL}?token_ws=${token}`)

    const other = await start(shop, 1)
    const abort = await request(build()).post('/api/v1/payments/webpay/simulada/resultado').type('form').send({ token_ws: other, accion: 'anular' })
    const location = new URL(abort.headers.location as string)
    expect(location.searchParams.get('TBK_TOKEN')).toBe(other)
    expect(location.searchParams.get('TBK_ORDEN_COMPRA')).toBe((await paymentOf(other)).buyOrder)
  })
})

describe('GET /payments', () => {
  it('los pagos de la tienda de la sesión, del más nuevo al más antiguo', async () => {
    const shop = await owner()
    const other = await owner('luis@otra.cl', 'Otra tienda')
    const first = await start(shop, 1)
    gateway.pay(first)
    await back({ token_ws: first })
    await start(shop, 6)
    await start(other, 12)

    const res = await request(build()).get('/api/v1/payments').set(auth(shop.token))
    expect(res.status).toBe(200)
    expect(res.body.payments).toHaveLength(2)
    expect(res.body.payments.map((p: { months: number; status: string }) => [p.months, p.status]).sort()).toEqual([
      [1, 'aprobado'],
      [6, 'pendiente'],
    ])
    const approved = res.body.payments.find((p: { status: string }) => p.status === 'aprobado')
    expect(approved).toMatchObject({ amountClp: 9990, cardLast4: '6623', paidAt: NOW.toISOString() })
    expect(approved.gateway).toBe('webpay')
    expect(Object.keys(approved).sort()).toEqual(['amountClp', 'cardLast4', 'createdAt', 'gateway', 'id', 'months', 'paidAt', 'status'])
    expect((await request(build()).get('/api/v1/payments')).status).toBe(401)
  })
})

describe('conciliación npm run job:payments (criterio 4)', () => {
  const run = (minutes: number) =>
    reconcilePayments({
      db: prisma,
      logger: captureLogger().logger,
      clock: minutesLater(minutes),
      gateway,
      mercadoPago: new DemoMercadoPagoGateway(TEST_APP_ORIGIN),
    })

  it('cierra los pendientes de más de 10 minutos según Transbank; un aprobado activa el plan; es idempotente', async () => {
    const shop = await owner()
    const paid = await start(shop, 1)
    const untouched = await start(shop, 1)
    const rejected = await start(shop, 1)
    gateway.pay(paid)
    gateway.pay(rejected, 'rechazar')

    const early = await run(5)
    expect(early).toMatchObject({ status: 'ok', affectedRows: 0 })

    const first = await run(11)
    expect(first).toMatchObject({ status: 'ok', affectedRows: 3, detail: null })
    expect((await paymentOf(paid)).status).toBe('aprobado')
    expect((await paymentOf(untouched)).status).toBe('anulado')
    expect((await paymentOf(rejected)).status).toBe('rechazado')
    expect((await mine(shop)).body.plan.code).toBe('emprendedor')
    const [update] = (await audits('payment.update')).filter((entry) => (entry.newValue as { status: string }).status === 'aprobado')
    expect(update).toMatchObject({ reason: 'Conciliación de WebPay' })

    const second = await run(20)
    expect(second).toMatchObject({ status: 'ok', affectedRows: 0 })
    const runs = await prisma.jobRun.findMany({ where: { name: RECONCILE_PAYMENTS_JOB } })
    expect(runs).toHaveLength(3)
    expect(await prisma.auditLog.count({ where: { action: 'plan.change' } })).toBe(1)
  })

  it('si Transbank falla con un pago, la ejecución queda en error y los demás se cierran', async () => {
    const shop = await owner()
    const tokens = [await start(shop, 1), await start(shop, 1)]
    gateway.failNext('status')
    const result = await run(11)
    expect(result.status).toBe('error')
    expect(result.affectedRows).toBe(1)
    const payments = await Promise.all(tokens.map(paymentOf))
    const failing = payments.find((payment) => payment.status === 'pendiente')
    expect(payments.map((payment) => payment.status).sort()).toEqual(['anulado', 'pendiente'])
    expect(result.detail).toContain(`pago ${failing?.id}: Falla simulada de WebPay en status`)
    const saved = await prisma.jobRun.findUniqueOrThrow({ where: { id: result.id } })
    expect(saved).toMatchObject({ status: 'error', affectedRows: 1 })
  })
})

describe('pasarela simulada', () => {
  it('solo se permite con NODE_ENV=test', () => {
    expect(() => new FakeWebpayGateway(TEST_APP_ORIGIN, 'development')).toThrow(/NODE_ENV=test/)
    expect(() => new FakeWebpayGateway(TEST_APP_ORIGIN, 'production')).toThrow(/NODE_ENV=test/)
  })

  it('fuera de test, la app no monta el formulario simulado', async () => {
    const app = createApp({
      env: testEnv({ NODE_ENV: 'development' }),
      logger: captureLogger().logger,
      prisma,
      rateLimit: { windowMs: 60_000, limit: 10_000 },
    })
    expect((await request(app).get('/api/v1/payments/webpay/simulada?token_ws=x')).status).toBe(404)
  })
})
