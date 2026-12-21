import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { requireRole } from '../../shared/auth/require-auth.js'
import {
  CreateTicketBodySchema,
  NpsBodySchema,
  TicketIdParamSchema,
  TicketStatusFilterSchema,
  UpdateTicketBodySchema,
} from './support.schemas.js'
import type { SupportService } from './support.service.js'

export interface SupportRouterDeps {
  service: SupportService
  requireAuth: RequestHandler
}

/** `/api/v1/support` (spec 4D-1): tickets del emprendedor, siempre los de su tienda. */
export function supportRouter(deps: SupportRouterDeps): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))
  router.post('/tickets', async (req, res) => {
    const body = CreateTicketBodySchema.parse(req.body)
    res.status(201).json({ ticket: await deps.service.createTicket(actorOf(req), body) })
  })
  router.get('/tickets', async (req, res) => {
    res.json({ tickets: await deps.service.myTickets(actorOf(req)) })
  })
  return router
}

/** `/api/v1/nps` (spec 4D-1): la encuesta del emprendedor. */
export function npsRouter(deps: SupportRouterDeps): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))
  router.get('/me', async (req, res) => {
    res.json(await deps.service.npsStatus(actorOf(req)))
  })
  router.post('/', async (req, res) => {
    const body = NpsBodySchema.parse(req.body)
    await deps.service.answerNps(actorOf(req), body)
    res.status(201).json({ saved: true })
  })
  return router
}

/** `/api/v1/admin` (spec 4D-1, D-10): bandeja de soporte y resumen del NPS, solo `admin_plataforma`. */
export function adminRouter(deps: SupportRouterDeps): Router {
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_plataforma'))
  router.get('/support/tickets', async (req, res) => {
    const { estado } = TicketStatusFilterSchema.parse(req.query)
    res.json(await deps.service.inbox(estado))
  })
  router.patch('/support/tickets/:id', async (req, res) => {
    const { id } = TicketIdParamSchema.parse(req.params)
    const body = UpdateTicketBodySchema.parse(req.body)
    res.json({ ticket: await deps.service.updateTicket(actorOf(req), id, body) })
  })
  router.get('/nps', async (_req, res) => {
    res.json(await deps.service.npsSummary())
  })
  return router
}
