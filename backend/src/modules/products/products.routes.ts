import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import { CreateProductBodySchema } from './products.schemas.js'
import type { ProductsService } from './products.service.js'

export interface ProductsRouterDeps {
  service: ProductsService
  requireAuth: RequestHandler
}

/** `/api/v1/products` (spec 1B-1, decisión 5): alta en la tienda del usuario de la sesión. */
export function productsRouter(deps: ProductsRouterDeps): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))

  router.post('/', async (req, res) => {
    const body = CreateProductBodySchema.parse(req.body)
    res.status(201).json({ product: await deps.service.create(actorOf(req), body) })
  })

  return router
}
