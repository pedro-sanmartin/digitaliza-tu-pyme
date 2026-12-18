import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import type { UploadsService } from './uploads.service.js'

export interface UploadsRouterDeps {
  service: UploadsService
  requireAuth: RequestHandler
}

/**
 * `/api/v1/uploads` (spec 2A-1, alcance 7): firma de corta vida para que el navegador suba la foto
 * directo a Cloudinary, fijando la carpeta de la tienda y los formatos. El secreto nunca sale.
 */
export function uploadsRouter(deps: UploadsRouterDeps): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))

  router.post('/signature', async (req, res) => {
    res.json(await deps.service.signature(actorOf(req)))
  })

  return router
}
