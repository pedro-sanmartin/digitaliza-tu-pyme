import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import {
  CreateProductBodySchema,
  ListProductsQuerySchema,
  ProductIdParamSchema,
  UpdateProductBodySchema,
} from './products.schemas.js'
import type { ProductsService } from './products.service.js'

export interface ProductsRouterDeps {
  service: ProductsService
  requireAuth: RequestHandler
}

/** `/api/v1/products` (spec 1B-1 alta; spec 2A-1 catálogo): siempre en la tienda del usuario de la sesión. */
export function productsRouter(deps: ProductsRouterDeps): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))

  router.get('/', async (req, res) => {
    const query = ListProductsQuerySchema.parse(req.query)
    res.json(await deps.service.list(actorOf(req), query))
  })

  router.post('/', async (req, res) => {
    const body = CreateProductBodySchema.parse(req.body)
    res.status(201).json({ product: await deps.service.create(actorOf(req), body) })
  })

  router.get('/:id', async (req, res) => {
    const { id } = ProductIdParamSchema.parse(req.params)
    res.json({ product: await deps.service.get(actorOf(req), id) })
  })

  router.patch('/:id', async (req, res) => {
    const { id } = ProductIdParamSchema.parse(req.params)
    const body = UpdateProductBodySchema.parse(req.body)
    res.json({ product: await deps.service.update(actorOf(req), id, body) })
  })

  router.delete('/:id', async (req, res) => {
    const { id } = ProductIdParamSchema.parse(req.params)
    await deps.service.remove(actorOf(req), id)
    res.status(204).end()
  })

  return router
}
