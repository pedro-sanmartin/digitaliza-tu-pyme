import express, { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import { fakeWebpayRouter, FakeWebpayGateway } from './fake-webpay.js'
import { StartWebpayBodySchema, WebpayReturnSchema } from './payments.schemas.js'
import type { PaymentsService } from './payments.service.js'
import type { WebpayGateway } from './webpay-gateway.js'

export interface PaymentsRouterDeps {
  service: PaymentsService
  requireAuth: RequestHandler
  gateway: WebpayGateway
  /** Origen del frontend: el retorno redirige a `APP_ORIGIN/cuenta`. */
  appOrigin: string
}

/** `/api/v1/payments` (spec 4B-1): pagar el Plan Emprendedor con WebPay y ver los pagos de la tienda. */
export function paymentsRouter(deps: PaymentsRouterDeps): Router {
  const router = Router()
  const owner = [deps.requireAuth, requireRole('admin_tienda')]

  // Retorno de WebPay (decisión 3): público, porque llega el navegador desde Transbank. Solo confía en el
  // token, que se confirma con Transbank; el resultado nunca sale de la URL.
  const handleReturn: RequestHandler = async (req, res) => {
    const source = req.method === 'POST' ? (req.body as unknown) : req.query
    const parsed = WebpayReturnSchema.safeParse(source ?? {})
    const result = parsed.success ? await deps.service.handleReturn(parsed.data, req.correlationId) : 'error'
    const target = new URL('/cuenta', deps.appOrigin)
    target.searchParams.set('pago', result)
    target.hash = 'mi-plan'
    res.redirect(303, target.toString())
  }
  router.get('/webpay/return', handleReturn)
  router.post('/webpay/return', express.urlencoded({ extended: false, limit: '10kb' }), handleReturn)

  if (deps.gateway instanceof FakeWebpayGateway) router.use('/webpay/simulada', fakeWebpayRouter(deps.gateway))

  router.post('/webpay', ...owner, async (req, res) => {
    const { months } = StartWebpayBodySchema.parse(req.body)
    res.status(201).json(await deps.service.startWebpay(actorOf(req), months))
  })

  router.get('/', ...owner, async (req, res) => {
    res.json({ payments: await deps.service.list(actorOf(req)) })
  })

  return router
}
