import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import { CreateOrderBodySchema, ListOrdersQuerySchema, OrderParamSchema, StatusBodySchema } from './orders.schemas.js'
import type { OrdersService } from './orders.service.js'

export interface OrdersRouterDeps {
  service: OrdersService
  requireAuth: RequestHandler
}

/** `/api/v1/orders` (spec 3A-1): siempre en la tienda del usuario de la sesión. */
export function ordersRouter(deps: OrdersRouterDeps): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))

  router.get('/', async (req, res) => {
    const query = ListOrdersQuerySchema.parse(req.query)
    res.json(await deps.service.list(actorOf(req), query))
  })

  router.post('/', async (req, res) => {
    const body = CreateOrderBodySchema.parse(req.body)
    res.status(201).json({ order: await deps.service.create(actorOf(req), body) })
  })

  router.get('/:id', async (req, res) => {
    const { id } = OrderParamSchema.parse(req.params)
    res.json({ order: await deps.service.detail(actorOf(req), id) })
  })

  router.patch('/:id/status', async (req, res) => {
    const { id } = OrderParamSchema.parse(req.params)
    const body = StatusBodySchema.parse(req.body)
    res.json({ order: await deps.service.changeStatus(actorOf(req), id, body) })
  })

  return router
}
