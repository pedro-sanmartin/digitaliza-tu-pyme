import { Router } from 'express'
import { sendProblem } from '../../shared/http/problem.js'
import type { HealthLive, HealthReady } from './health.schemas.js'
import { isDatabaseReady, type DatabasePing } from './health.service.js'

/**
 * Health checks públicos (STACK §7). No exponen versión, host ni detalles de la BD.
 * `live` no toca la BD; `ready` hace `SELECT 1` con plazo de 2 s. El 503 queda en el log de la petición (warn).
 */
export function healthRouter(ping: DatabasePing): Router {
  const router = Router()

  router.get('/live', (_req, res) => {
    const body: HealthLive = { status: 'ok' }
    res.set('cache-control', 'no-store').json(body)
  })

  router.get('/ready', async (req, res) => {
    res.set('cache-control', 'no-store')
    if (await isDatabaseReady(ping)) {
      const body: HealthReady = { status: 'ok', db: 'ok' }
      res.json(body)
      return
    }
    sendProblem(req, res, 503, { detail: 'La base de datos no está disponible.' })
  })

  return router
}
