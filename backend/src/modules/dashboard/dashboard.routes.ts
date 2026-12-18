import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import type { DashboardService } from './dashboard.service.js'

export interface DashboardRouterDeps {
  service: DashboardService
  requireAuth: RequestHandler
}

/** `/api/v1/dashboard` (spec 2C-1): el resumen de la tienda del usuario de la sesión. */
export function dashboardRouter(deps: DashboardRouterDeps): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))

  router.get('/', async (req, res) => {
    res.json(await deps.service.summary(actorOf(req)))
  })

  return router
}
