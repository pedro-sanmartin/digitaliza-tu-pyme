import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import { SalesReportQuerySchema } from './reports.schemas.js'
import type { ReportsService } from './reports.service.js'

export interface ReportsRouterDeps {
  service: ReportsService
  requireAuth: RequestHandler
}

/** `/api/v1/reports` (spec 3C-1): reportes de la tienda del usuario de la sesión. */
export function reportsRouter(deps: ReportsRouterDeps): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))

  router.get('/sales', async (req, res) => {
    const query = SalesReportQuerySchema.parse(req.query)
    res.json(await deps.service.sales(actorOf(req), query))
  })

  router.get('/sales.csv', async (req, res) => {
    const query = SalesReportQuerySchema.parse(req.query)
    const file = await deps.service.exportSales(actorOf(req), query)
    res
      .status(200)
      .set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${file.filename}"`,
        'Cache-Control': 'no-store',
      })
      .send(file.content)
  })

  return router
}
