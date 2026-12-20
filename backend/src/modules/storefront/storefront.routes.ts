import { Router, type Request } from 'express'
import { HttpError } from '../../shared/http/problem.js'
import { baseRateLimit, type RateLimitOptions } from '../../shared/middleware/security.js'
import { StorefrontOrderBodySchema, StorefrontParamSchema, TRAP_FIELD } from './storefront.schemas.js'
import { STORE_NOT_FOUND, type StorefrontService } from './storefront.service.js'

/** Decisión 4: 10 pedidos web por hora desde una misma IP, además del límite base. */
export const DEFAULT_STOREFRONT_ORDER_LIMIT: RateLimitOptions = { windowMs: 60 * 60 * 1000, limit: 10 }

export interface StorefrontRouterDeps {
  service: StorefrontService
  orderRateLimit?: RateLimitOptions
}

/** Un slug mal formado se responde como una tienda que no existe. */
function slugOf(req: Request): string {
  const params = StorefrontParamSchema.safeParse(req.params)
  if (!params.success) throw new HttpError(404, STORE_NOT_FOUND)
  return params.data.slug
}

/** Campo trampa con texto = bot (decisión 4); se revisa antes que el resto del cuerpo. */
function caughtByTrap(body: unknown): boolean {
  if (typeof body !== 'object' || body === null) return false
  const trap = (body as Record<string, unknown>)[TRAP_FIELD]
  return trap !== undefined && trap !== null && !(typeof trap === 'string' && trap.trim() === '')
}

/**
 * `/api/v1/storefront` (spec 3B-1): endpoints **públicos** de la vitrina (STACK §7, D-09). No leen la
 * sesión: solo muestran tiendas visibles y crean pedidos Nuevos con canal `web`.
 */
export function storefrontRouter(deps: StorefrontRouterDeps): Router {
  const router = Router()

  router.get('/:slug', async (req, res) => {
    res.json(await deps.service.show(slugOf(req)))
  })

  router.post('/:slug/orders', baseRateLimit(deps.orderRateLimit ?? DEFAULT_STOREFRONT_ORDER_LIMIT), async (req, res) => {
    // Primero la tienda: una oculta o inexistente es 404 aunque el cuerpo venga mal (criterio 2).
    const store = await deps.service.visible(slugOf(req))
    if (caughtByTrap(req.body)) throw new HttpError(400, 'No pudimos registrar el pedido.')
    const body = StorefrontOrderBodySchema.parse(req.body)
    res.status(201).json(await deps.service.order(store, body, req.correlationId))
  })

  return router
}
