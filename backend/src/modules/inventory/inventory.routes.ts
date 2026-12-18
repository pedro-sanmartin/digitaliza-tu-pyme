import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import {
  AdjustBodySchema,
  ExportInventoryQuerySchema,
  InventoryProductParamSchema,
  ListInventoryQuerySchema,
  MinimumBodySchema,
  RestockBodySchema,
} from './inventory.schemas.js'
import type { InventoryService } from './inventory.service.js'

export interface InventoryRouterDeps {
  service: InventoryService
  requireAuth: RequestHandler
}

/** `/api/v1/inventory` (spec 2B-1): siempre en la tienda del usuario de la sesión. */
export function inventoryRouter(deps: InventoryRouterDeps): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))

  router.get('/', async (req, res) => {
    const query = ListInventoryQuerySchema.parse(req.query)
    res.json(await deps.service.list(actorOf(req), query))
  })

  router.get('/alerts', async (req, res) => {
    res.json(await deps.service.alerts(actorOf(req)))
  })

  router.get('/export', async (req, res) => {
    const query = ExportInventoryQuerySchema.parse(req.query)
    const { filename, csv } = await deps.service.export(actorOf(req), query)
    res
      .status(200)
      .set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      })
      .send(csv)
  })

  router.post('/:productId/restock', async (req, res) => {
    const { productId } = InventoryProductParamSchema.parse(req.params)
    const body = RestockBodySchema.parse(req.body)
    res.json({ item: await deps.service.restock(actorOf(req), productId, body) })
  })

  router.post('/:productId/adjust', async (req, res) => {
    const { productId } = InventoryProductParamSchema.parse(req.params)
    const body = AdjustBodySchema.parse(req.body)
    res.json({ item: await deps.service.adjust(actorOf(req), productId, body) })
  })

  router.patch('/:productId', async (req, res) => {
    const { productId } = InventoryProductParamSchema.parse(req.params)
    const body = MinimumBodySchema.parse(req.body)
    res.json({ item: await deps.service.setMinimum(actorOf(req), productId, body) })
  })

  router.get('/:productId/movements', async (req, res) => {
    const { productId } = InventoryProductParamSchema.parse(req.params)
    res.json(await deps.service.movements(actorOf(req), productId))
  })

  return router
}
