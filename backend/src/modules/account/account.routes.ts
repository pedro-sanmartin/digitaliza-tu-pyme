import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { clearRefreshCookie } from '../../shared/auth/cookies.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import { DeleteAccountBodySchema, UpdateAccountBodySchema } from './account.schemas.js'
import type { AccountService } from './account.service.js'

export interface AccountRouterDeps {
  service: AccountService
  requireAuth: RequestHandler
}

/** `/api/v1/account` (spec 4D-1): siempre la cuenta de la sesión. */
export function accountRouter(deps: AccountRouterDeps): Router {
  const { service } = deps
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))

  router.patch('/me', async (req, res) => {
    const body = UpdateAccountBodySchema.parse(req.body)
    res.json({ user: await service.update(actorOf(req), body) })
  })

  router.get('/export', async (req, res) => {
    const data = await service.export(actorOf(req))
    const day = data.exportedAt.slice(0, 10)
    res.set('cache-control', 'no-store')
    res.attachment(`mis-datos-digitalizatupyme-${day}.json`)
    res.json(data)
  })

  router.delete('/me', async (req, res) => {
    const body = DeleteAccountBodySchema.parse(req.body)
    await service.delete(actorOf(req), body)
    clearRefreshCookie(res)
    res.status(204).end()
  })

  return router
}
