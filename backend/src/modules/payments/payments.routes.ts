import express, { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import { HttpError } from '../../shared/http/problem.js'
import { demoMercadoPagoRouter, DemoMercadoPagoGateway } from './demo-mercadopago.js'
import { fakeWebpayRouter, FakeWebpayGateway } from './fake-webpay.js'
import type { MercadoPagoGateway } from './mercadopago-gateway.js'
import type { MercadoPagoService } from './mercadopago.service.js'
import { MercadoPagoReturnSchema, MercadoPagoWebhookSchema, StartWebpayBodySchema, WebpayReturnSchema } from './payments.schemas.js'
import type { PaymentsService } from './payments.service.js'
import type { ReturnResult } from './payments.shared.js'
import type { WebpayGateway } from './webpay-gateway.js'

export interface PaymentsRouterDeps {
  service: PaymentsService
  requireAuth: RequestHandler
  gateway: WebpayGateway
  mercadoPago: MercadoPagoService
  mercadoPagoGateway: MercadoPagoGateway
  /** Origen del frontend: el retorno redirige a `APP_ORIGIN/cuenta`. */
  appOrigin: string
}

/** `/api/v1/payments` (specs 4B-1 y 4C-1): pagar el Plan Emprendedor con WebPay o Mercado Pago y ver los pagos. */
export function paymentsRouter(deps: PaymentsRouterDeps): Router {
  const router = Router()
  const owner = [deps.requireAuth, requireRole('admin_tienda')]
  const backToAccount = (res: Parameters<RequestHandler>[1], result: ReturnResult) => {
    const target = new URL('/cuenta', deps.appOrigin)
    target.searchParams.set('pago', result)
    target.hash = 'mi-plan'
    res.redirect(303, target.toString())
  }

  // Retorno de WebPay (decisión 3): público, porque llega el navegador desde Transbank. Solo confía en el
  // token, que se confirma con Transbank; el resultado nunca sale de la URL.
  const handleReturn: RequestHandler = async (req, res) => {
    const source = req.method === 'POST' ? (req.body as unknown) : req.query
    const parsed = WebpayReturnSchema.safeParse(source ?? {})
    const result = parsed.success ? await deps.service.handleReturn(parsed.data, req.correlationId) : 'error'
    backToAccount(res, result)
  }
  router.get('/webpay/return', handleReturn)
  router.post('/webpay/return', express.urlencoded({ extended: false, limit: '10kb' }), handleReturn)

  if (deps.gateway instanceof FakeWebpayGateway) router.use('/webpay/simulada', fakeWebpayRouter(deps.gateway))

  // Retorno de Checkout Pro (spec 4C-1, alcance 3): público; el estado se consulta en Mercado Pago.
  router.get('/mercadopago/return', async (req, res) => {
    const parsed = MercadoPagoReturnSchema.safeParse(req.query)
    const result = parsed.success ? await deps.mercadoPago.handleReturn(parsed.data, req.correlationId) : 'error'
    backToAccount(res, result)
  })

  // Webhook firmado (alcance 4): público; 401 si la firma no es válida, 200 en lo demás para que no reintente.
  router.post('/mercadopago/webhook', async (req, res) => {
    const body = MercadoPagoWebhookSchema.safeParse(req.body ?? {})
    const queryId = typeof req.query['data.id'] === 'string' ? req.query['data.id'] : null
    const bodyId = body.success && body.data.data?.id !== undefined ? String(body.data.data.id) : null
    const queryType = typeof req.query.type === 'string' ? req.query.type : null
    const result = await deps.mercadoPago.handleWebhook(
      {
        signature: req.get('x-signature'),
        requestId: req.get('x-request-id'),
        dataId: queryId ?? bodyId,
        type: queryType ?? (body.success ? (body.data.type ?? null) : null),
      },
      req.correlationId,
    )
    if (result === 'firma-invalida') throw new HttpError(401, 'Firma del webhook inválida.')
    res.json({ result })
  })

  if (deps.mercadoPagoGateway instanceof DemoMercadoPagoGateway) {
    router.use('/mercadopago/demo', demoMercadoPagoRouter(deps.mercadoPagoGateway, deps.appOrigin))
  }

  router.post('/mercadopago', ...owner, async (req, res) => {
    const { months } = StartWebpayBodySchema.parse(req.body)
    res.status(201).json(await deps.mercadoPago.start(actorOf(req), months))
  })

  router.post('/webpay', ...owner, async (req, res) => {
    const { months } = StartWebpayBodySchema.parse(req.body)
    res.status(201).json(await deps.service.startWebpay(actorOf(req), months))
  })

  router.get('/', ...owner, async (req, res) => {
    res.json({ payments: await deps.service.list(actorOf(req)) })
  })

  return router
}
