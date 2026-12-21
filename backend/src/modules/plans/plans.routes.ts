import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import type { PlansService } from './plans.service.js'

/** `/api/v1/plans` (spec 4A-1): los planes con su precio y límites. Pública: solo datos comerciales. */
export function plansRouter(deps: { service: PlansService }): Router {
  const router = Router()
  router.get('/', async (_req, res) => {
    res.json({ plans: await deps.service.list() })
  })
  return router
}

/** `/api/v1/subscriptions` (spec 4A-1): el plan y la vigencia de la tienda de la sesión. */
export function subscriptionsRouter(deps: { service: PlansService; requireAuth: RequestHandler }): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))
  router.get('/me', async (req, res) => {
    res.json(await deps.service.mine(actorOf(req)))
  })
  return router
}
