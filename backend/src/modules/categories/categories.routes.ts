import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import { CategoryBodySchema, CategoryIdParamSchema } from './categories.schemas.js'
import type { CategoriesService } from './categories.service.js'

export interface CategoriesRouterDeps {
  service: CategoriesService
  requireAuth: RequestHandler
}

/** `/api/v1/categories` (spec 2A-1, alcance 6): categorías de la tienda del usuario de la sesión. */
export function categoriesRouter(deps: CategoriesRouterDeps): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))

  router.get('/', async (req, res) => {
    res.json({ items: await deps.service.list(actorOf(req)) })
  })

  router.post('/', async (req, res) => {
    const body = CategoryBodySchema.parse(req.body)
    res.status(201).json({ category: await deps.service.create(actorOf(req), body) })
  })

  router.patch('/:id', async (req, res) => {
    const { id } = CategoryIdParamSchema.parse(req.params)
    const body = CategoryBodySchema.parse(req.body)
    res.json({ category: await deps.service.rename(actorOf(req), id, body) })
  })

  router.delete('/:id', async (req, res) => {
    const { id } = CategoryIdParamSchema.parse(req.params)
    await deps.service.remove(actorOf(req), id)
    res.status(204).end()
  })

  return router
}
