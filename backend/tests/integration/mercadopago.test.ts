import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp, defaultMercadoPago } from '../../src/app.js'
import { reconcilePayments } from '../../src/jobs/reconcile-payments.job.js'
import { DEMO_CARD_LAST4, DemoMercadoPagoGateway } from '../../src/modules/payments/demo-mercadopago.js'
import { FakeWebpayGateway } from '../../src/modules/payments/fake-webpay.js'
import { MercadoPagoSdkGateway } from '../../src/modules/payments/mercadopago-gateway.js'
import { signatureManifest, signManifest } from '../../src/modules/payments/mercadopago.rules.js'
import { createPrisma } from '../../src/shared/db/prisma.js'
import { captureLogger, TEST_APP_ORIGIN, testEnv } from '../helpers.js'

/**
 * Criterios 1–4 de la spec 4C-1 contra PostgreSQL real, con la pasarela de demostración de Mercado Pago
 * (decisión 5). Las tiendas no usan el slug de la demo: esta base la comparte la E2E del frontend.
 */

const prisma = createPrisma(process.env.DATABASE_URL ?? '')
afterAll(async () => {
  await prisma.$disconnect()
})

let gateway: DemoMercadoPagoGateway
beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "pagos", "ejecuciones_job", "auditoria", "sesiones", "detalle_ventas", "ventas", "movimientos_inventario", "inventarios", "productos", "categorias", "suscripciones", "tiendas", "usuarios" RESTART IDENTITY CASCADE',
  )
  gateway = new DemoMercadoPagoGateway(TEST_APP_ORIGIN)
})

const PASSWORD = 'pan amasado de la casa'
const SECRET = 'secreto-de-prueba-del-webhook-0123'
/** 21 de diciembre de 2026, 12:00 en Chile (UTC−3). */
const NOW = new Date('2026-12-21T15:00:00Z')
const minutesLater = (minutes: number) => () => new Date(NOW.getTime() + minutes * 60_000)
const auth = (token: string) => ({ authorization: `Bearer ${token}` })
const RETURN_PATH = '/api/v1/payments/mercadopago/return'
const account = (result: string) => `${TEST_APP_ORIGIN}/cuenta?pago=${result}#mi-plan`

function build(options: { secret?: string | undefined; clock?: () => Date } = {}) {
  return createApp({
    env: testEnv({ MERCADOPAGO_WEBHOOK_SECRET: 'secret' in options ? options.secret : SECRET }),
    logger: captureLogger().logger,
    prisma,
    clock: options.clock ?? (() => NOW),
    rateLimit: { windowMs: 60_000, limit: 10_000 },
    webpay: new FakeWebpayGateway(TEST_APP_ORIGIN, 'test'),
    mercadoPago: gateway,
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

/** Crea el pago y devuelve el id de la preferencia. */
async function start(shop: Owner, months = 3): Promise<string> {
  const res = await request(build()).post('/api/v1/payments/mercadopago').set(auth(shop.token)).send({ months })
  expect(res.status).toBe(201)
  return new URL(res.body.url as string).searchParams.get('preferencia') ?? ''
}

const paymentOf = (preferenceId: string) => prisma.payment.findFirstOrThrow({ where: { externalReference: preferenceId } })
const mine = (shop: Owner) => request(build()).get('/api/v1/subscriptions/me').set(auth(shop.token))
const audits = (action: string) => prisma.auditLog.findMany({ where: { action }, orderBy: { createdAt: 'asc' } })

/** Vuelve como Checkout Pro después de pagar (o rechazar) en la página de demostración. */
async function payAndReturn(preferenceId: string, action: 'pagar' | 'rechazar' = 'pagar') {
  const payment = gateway.pay(preferenceId, action)
  const res = await request(build())
    .get(RETURN_PATH)
    .query({ payment_id: payment.id, status: payment.status, external_reference: payment.externalReference, preference_id: preferenceId })
  return { payment, res }
}

function webhook(dataId: string, options: { secret?: string; signedId?: string; type?: string; app?: ReturnType<typeof build> } = {}) {
  const ts = '1766329200'
  const requestId = `req-${dataId}`
  const v1 = signManifest(options.secret ?? SECRET, signatureManifest({ dataId: options.signedId ?? dataId, requestId, ts }))
  return request(options.app ?? build())
    .post(`/api/v1/payments/mercadopago/webhook?data.id=${dataId}&type=${options.type ?? 'payment'}`)
    .set('x-signature', `ts=${ts},v1=${v1}`)
    .set('x-request-id', requestId)
    .send({ action: 'payment.updated', type: options.type ?? 'payment', data: { id: dataId } })
}

describe('POST /payments/mercadopago (criterio 1)', () => {
  it('crea la preferencia por $9.990 × meses y guarda el pago pendiente con su auditoría', async () => {
    const shop = await owner()
    const res = await request(build()).post('/api/v1/payments/mercadopago').set(auth(shop.token)).send({ months: 3 })
    expect(res.status).toBe(201)
    expect(res.body.url).toMatch(new RegExp(`^${TEST_APP_ORIGIN}/api/v1/payments/mercadopago/demo\\?preferencia=demo-`))
    const preferenceId = new URL(res.body.url as string).searchParams.get('preferencia') ?? ''
    const preference = gateway.preference(preferenceId)
    expect(preference).toMatchObject({
      amount: 29970,
      title: 'Plan Emprendedor · 3 meses',
      returnUrl: `${TEST_APP_ORIGIN}${RETURN_PATH}`,
      // En local no hay URL pública https: Mercado Pago no notificaría.
      notificationUrl: null,
    })
    const payment = await paymentOf(preferenceId)
    expect(payment).toMatchObject({
      gateway: 'mercadopago',
      status: 'pendiente',
      amountClp: 29970,
      months: 3,
      storeId: shop.storeId,
      createdById: shop.userId,
      buyOrder: preference?.externalReference,
      gatewayPaymentId: null,
    })
    const [created] = await audits('payment.create')
    expect(created?.newValue).toMatchObject({ status: 'pendiente', gateway: 'mercadopago', months: 3, amountClp: 29970 })
  })

  it('valida los meses (422) y pide sesión (401)', async () => {
    const shop = await owner()
    const bad = await request(build()).post('/api/v1/payments/mercadopago').set(auth(shop.token)).send({ months: 2 })
    expect(bad.status).toBe(422)
    expect(JSON.stringify(bad.body)).toContain('Elige 1, 3, 6 o 12 meses.')
    expect((await request(build()).post('/api/v1/payments/mercadopago').send({ months: 1 })).status).toBe(401)
  })

  it('si Mercado Pago no responde: 502 y no guarda nada', async () => {
    const shop = await owner()
    gateway.failNext('create')
    const res = await request(build()).post('/api/v1/payments/mercadopago').set(auth(shop.token)).send({ months: 1 })
    expect(res.status).toBe(502)
    expect(res.body.detail).toBe('No pudimos conectar con Mercado Pago. Intenta de nuevo en unos minutos.')
    expect(await prisma.payment.count()).toBe(0)
  })
})

describe('retorno de Mercado Pago (criterio 2)', () => {
  it('aprobado: activa el plan una sola vez, con el id del pago y la auditoría', async () => {
    const shop = await owner()
    const preferenceId = await start(shop, 3)
    const { payment, res } = await payAndReturn(preferenceId)
    expect(res.status).toBe(303)
    expect(res.headers.location).toBe(account('aprobado'))

    const saved = await paymentOf(preferenceId)
    expect(saved).toMatchObject({ status: 'aprobado', gatewayPaymentId: payment.id, cardLast4: DEMO_CARD_LAST4, reconciled: true })
    expect(saved.subscriptionId).not.toBeNull()
    const plan = (await mine(shop)).body
    expect(plan.plan.code).toBe('emprendedor')
    const [update] = await audits('payment.update')
    expect(update).toMatchObject({ reason: 'Retorno de Mercado Pago' })
    expect(update?.newValue).toMatchObject({ status: 'aprobado', source: 'retorno', gatewayPaymentId: payment.id })

    // El mismo retorno otra vez (o en paralelo) no extiende de nuevo.
    const again = () =>
      request(build()).get(RETURN_PATH).query({ payment_id: payment.id, external_reference: payment.externalReference, preference_id: preferenceId })
    const twice = await Promise.all([again(), again()])
    expect(twice.map((r) => r.headers.location)).toEqual([account('aprobado'), account('aprobado')])
    expect(await prisma.auditLog.count({ where: { action: 'plan.change' } })).toBe(1)
    expect((await mine(shop)).body.validity).toEqual(plan.validity)
  })

  it('el estado de la URL no cuenta: se consulta en Mercado Pago', async () => {
    const shop = await owner()
    const preferenceId = await start(shop, 1)
    const payment = gateway.pay(preferenceId, 'rechazar')
    const res = await request(build())
      .get(RETURN_PATH)
      .query({ payment_id: payment.id, status: 'approved', external_reference: payment.externalReference, preference_id: preferenceId })
    expect(res.headers.location).toBe(account('rechazado'))
    expect((await paymentOf(preferenceId)).status).toBe('rechazado')
    expect((await mine(shop)).body.plan.code).toBe('gratuito')
  })

  it('rechazado y después aprobado (reintento en Checkout Pro) activa el plan', async () => {
    const shop = await owner()
    const preferenceId = await start(shop, 1)
    expect((await payAndReturn(preferenceId, 'rechazar')).res.headers.location).toBe(account('rechazado'))
    const { payment, res } = await payAndReturn(preferenceId, 'pagar')
    expect(res.headers.location).toBe(account('aprobado'))
    expect(await paymentOf(preferenceId)).toMatchObject({ status: 'aprobado', gatewayPaymentId: payment.id })
    expect((await mine(shop)).body.plan.code).toBe('emprendedor')
  })

  it('volver sin pagar lo deja anulado; con otra preferencia no toca el pago', async () => {
    const shop = await owner()
    const preferenceId = await start(shop, 1)
    const { buyOrder } = await paymentOf(preferenceId)
    const forged = await request(build())
      .get(RETURN_PATH)
      .query({ payment_id: 'null', external_reference: buyOrder ?? '', preference_id: 'otra' })
    expect(forged.headers.location).toBe(account('error'))
    expect((await paymentOf(preferenceId)).status).toBe('pendiente')

    const res = await request(build())
      .get(RETURN_PATH)
      .query({ payment_id: 'null', status: 'null', external_reference: buyOrder ?? '', preference_id: preferenceId })
    expect(res.headers.location).toBe(account('anulado'))
    expect(await paymentOf(preferenceId)).toMatchObject({ status: 'anulado', detail: 'volvió sin pagar desde Mercado Pago' })
  })

  it('monto distinto: rechazado; Mercado Pago sin responder: pendiente; sin datos: error', async () => {
    const shop = await owner()
    const tampered = await start(shop, 1)
    const payment = gateway.pay(tampered, 'pagar')
    gateway.setPayment(payment.id, { amount: 1 })
    const res = await request(build())
      .get(RETURN_PATH)
      .query({ payment_id: payment.id, external_reference: payment.externalReference, preference_id: tampered })
    expect(res.headers.location).toBe(account('rechazado'))

    const other = await start(shop, 1)
    const second = gateway.pay(other, 'pagar')
    gateway.failNext('get')
    const down = await request(build()).get(RETURN_PATH).query({ payment_id: second.id })
    expect(down.headers.location).toBe(account('pendiente'))
    expect((await paymentOf(other)).status).toBe('pendiente')

    expect((await request(build()).get(RETURN_PATH)).headers.location).toBe(account('error'))
    expect((await mine(shop)).body.plan.code).toBe('gratuito')
  })
})

describe('webhook de Mercado Pago (criterio 3)', () => {
  it('con firma válida aplica el pago; repetirlo no extiende dos veces', async () => {
    const shop = await owner()
    const preferenceId = await start(shop, 6)
    const payment = gateway.pay(preferenceId, 'pagar')

    const first = await webhook(payment.id)
    expect(first.status).toBe(200)
    expect(first.body).toEqual({ result: 'procesado' })
    expect(await paymentOf(preferenceId)).toMatchObject({ status: 'aprobado', gatewayPaymentId: payment.id })
    const [update] = await audits('payment.update')
    expect(update).toMatchObject({ reason: 'Webhook de Mercado Pago' })

    expect((await webhook(payment.id)).status).toBe(200)
    // Después llega el navegador: ya estaba aprobado.
    const back = await request(build()).get(RETURN_PATH).query({ payment_id: payment.id })
    expect(back.headers.location).toBe(account('aprobado'))
    expect(await prisma.auditLog.count({ where: { action: 'plan.change' } })).toBe(1)
    expect(await prisma.auditLog.count({ where: { action: 'payment.update' } })).toBe(1)
  })

  it('401 sin firma, con firma inválida, de otro data.id o sin secreto configurado', async () => {
    const shop = await owner()
    const preferenceId = await start(shop, 1)
    const payment = gateway.pay(preferenceId, 'pagar')

    const unsigned = await request(build()).post(`/api/v1/payments/mercadopago/webhook?data.id=${payment.id}&type=payment`).send({})
    expect(unsigned.status).toBe(401)
    expect((await webhook(payment.id, { secret: 'otro-secreto-cualquiera-0123456' })).status).toBe(401)
    expect((await webhook(payment.id, { signedId: '999' })).status).toBe(401)
    expect((await webhook(payment.id, { app: build({ secret: undefined }) })).status).toBe(401)
    const malformed = await request(build())
      .post(`/api/v1/payments/mercadopago/webhook?data.id=${payment.id}&type=payment`)
      .set('x-signature', 'ts=abc,v1=xyz')
      .set('x-request-id', 'r')
      .send({})
    expect(malformed.status).toBe(401)
    expect((await paymentOf(preferenceId)).status).toBe('pendiente')
  })

  it('otros tipos de aviso o pagos que no son nuestros se ignoran con 200', async () => {
    const res = await webhook('123', { type: 'merchant_order' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ result: 'ignorado' })
    const shop = await owner()
    const preferenceId = await start(shop, 1)
    const payment = gateway.pay(preferenceId, 'pagar')
    gateway.setPayment(payment.id, { externalReference: 'DTPAJENO000000000000' })
    expect((await webhook(payment.id)).body).toEqual({ result: 'ignorado' })
  })
})

describe('GET /payments con Mercado Pago', () => {
  it('cada pago dice su medio', async () => {
    const shop = await owner()
    await payAndReturn(await start(shop, 1))
    await request(build()).post('/api/v1/payments/webpay').set(auth(shop.token)).send({ months: 3 })
    const res = await request(build()).get('/api/v1/payments').set(auth(shop.token))
    expect(res.body.payments.map((p: { gateway: string; status: string }) => [p.gateway, p.status]).sort()).toEqual([
      ['mercadopago', 'aprobado'],
      ['webpay', 'pendiente'],
    ])
  })
})

describe('conciliación con Mercado Pago (criterio 4)', () => {
  const run = (minutes: number) =>
    reconcilePayments({
      db: prisma,
      logger: captureLogger().logger,
      clock: minutesLater(minutes),
      gateway: new FakeWebpayGateway(TEST_APP_ORIGIN, 'test'),
      mercadoPago: gateway,
    })

  it('cierra los pendientes según la búsqueda por external_reference; es idempotente', async () => {
    const shop = await owner()
    const paid = await start(shop, 1)
    const abandoned = await start(shop, 1)
    const rejected = await start(shop, 1)
    const inProcess = await start(shop, 1)
    gateway.pay(paid, 'pagar')
    gateway.pay(rejected, 'rechazar')
    const waiting = gateway.pay(inProcess, 'pagar')
    gateway.setPayment(waiting.id, { status: 'in_process' })

    expect(await run(5)).toMatchObject({ status: 'ok', affectedRows: 0 })
    expect(await run(11)).toMatchObject({ status: 'ok', affectedRows: 3 })
    expect((await paymentOf(paid)).status).toBe('aprobado')
    expect((await paymentOf(abandoned)).status).toBe('anulado')
    expect((await paymentOf(rejected)).status).toBe('rechazado')
    expect((await paymentOf(inProcess)).status).toBe('pendiente')
    expect((await mine(shop)).body.plan.code).toBe('emprendedor')
    const approved = (await audits('payment.update')).find((entry) => (entry.newValue as { status: string }).status === 'aprobado')
    expect(approved).toMatchObject({ reason: 'Conciliación de Mercado Pago' })

    expect(await run(20)).toMatchObject({ status: 'ok', affectedRows: 0 })
    expect(await prisma.auditLog.count({ where: { action: 'plan.change' } })).toBe(1)
  })

  it('si Mercado Pago falla con un pago, la ejecución queda en error y los demás se cierran', async () => {
    const shop = await owner()
    const ids = [await start(shop, 1), await start(shop, 1)]
    gateway.failNext('search')
    const result = await run(11)
    expect(result.status).toBe('error')
    expect(result.affectedRows).toBe(1)
    const statuses = await Promise.all(ids.map(async (id) => (await paymentOf(id)).status))
    expect(statuses.sort()).toEqual(['anulado', 'pendiente'])
  })
})

describe('página de demostración', () => {
  it('muestra el total con su propia CSP y vuelve al retorno como Checkout Pro', async () => {
    const shop = await owner()
    const preferenceId = await start(shop, 12)
    const app = build()
    const page = await request(app).get('/api/v1/payments/mercadopago/demo').query({ preferencia: preferenceId })
    expect(page.status).toBe(200)
    expect(page.headers['content-type']).toMatch(/text\/html/)
    expect(page.text).toContain('$119.880')
    expect(page.text).toContain('no se cobra dinero real')
    expect(page.headers['content-security-policy']).toContain("style-src 'self'")
    expect(page.headers['content-security-policy']).toContain(`form-action 'self' ${TEST_APP_ORIGIN}`)
    const css = await request(app).get('/api/v1/payments/mercadopago/demo/estilos.css')
    expect(css.headers['content-type']).toMatch(/text\/css/)

    const back = await request(app)
      .post('/api/v1/payments/mercadopago/demo/resultado')
      .type('form')
      .send({ preferencia: preferenceId, accion: 'volver' })
    expect(back.status).toBe(303)
    const target = new URL(back.headers.location as string)
    expect(target.pathname).toBe(RETURN_PATH)
    expect(target.searchParams.get('payment_id')).toBe('null')
    expect(target.searchParams.get('preference_id')).toBe(preferenceId)

    const paid = await request(app)
      .post('/api/v1/payments/mercadopago/demo/resultado')
      .type('form')
      .send({ preferencia: preferenceId, accion: 'pagar' })
    expect(new URL(paid.headers.location as string).searchParams.get('status')).toBe('approved')
    expect((await request(app).get('/api/v1/payments/mercadopago/demo').query({ preferencia: 'x' })).status).toBe(404)
  })

  it('con MERCADOPAGO_ACCESS_TOKEN se usa el SDK y no se monta la página de demostración', async () => {
    const env = testEnv({ MERCADOPAGO_ACCESS_TOKEN: 'TEST-0000000000000000-000000-abcdef' })
    expect(defaultMercadoPago(env, TEST_APP_ORIGIN)).toBeInstanceOf(MercadoPagoSdkGateway)
    expect(defaultMercadoPago(testEnv(), TEST_APP_ORIGIN)).toBeInstanceOf(DemoMercadoPagoGateway)
    const app = createApp({ env, logger: captureLogger().logger, prisma, webpay: new FakeWebpayGateway(TEST_APP_ORIGIN, 'test') })
    expect((await request(app).get('/api/v1/payments/mercadopago/demo/estilos.css')).status).toBe(404)
  })
})
