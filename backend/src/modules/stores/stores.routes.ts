import { Router, type RequestHandler } from 'express'
import { actorOf } from '../../shared/auth/actor.js'
import { authOf, requireRole } from '../../shared/auth/require-auth.js'
import {
  CreateStoreBodySchema,
  OnboardingStep1BodySchema,
  OnboardingStep2BodySchema,
  OnboardingStep3BodySchema,
  OnboardingStep4BodySchema,
  OnboardingStepParamSchema,
  SlugAvailabilityQuerySchema,
  UpdateStoreBodySchema,
} from './stores.schemas.js'
import type { OnboardingStepBody, StoresService } from './stores.service.js'

export interface StoresRouterDeps {
  service: StoresService
  requireAuth: RequestHandler
}

/** `/api/v1/stores` (spec 1B-1): siempre la tienda del usuario de la sesión, nunca un id en la URL. */
export function storesRouter(deps: StoresRouterDeps): Router {
  const { service } = deps
  const router = Router()
  router.use(deps.requireAuth, requireRole('admin_tienda'))

  router.post('/', async (req, res) => {
    const body = CreateStoreBodySchema.parse(req.body)
    res.status(201).json({ store: await service.create(actorOf(req), body) })
  })

  router.get('/me', async (req, res) => {
    res.json({ store: await service.me(authOf(req).userId) })
  })

  router.patch('/me', async (req, res) => {
    const body = UpdateStoreBodySchema.parse(req.body)
    res.json({ store: await service.update(actorOf(req), body) })
  })

  router.patch('/me/onboarding/:step', async (req, res) => {
    const { step } = OnboardingStepParamSchema.parse(req.params)
    res.json({ store: await service.saveStep(actorOf(req), parseStep(step, req.body)) })
  })

  router.get('/slug-availability', async (req, res) => {
    const { slug } = SlugAvailabilityQuerySchema.parse(req.query)
    res.json(await service.slugAvailability(authOf(req).userId, slug))
  })

  return router
}

function parseStep(step: number, body: unknown): OnboardingStepBody {
  switch (step) {
    case 1:
      return { step, body: OnboardingStep1BodySchema.parse(body) }
    case 2:
      return { step, body: OnboardingStep2BodySchema.parse(body) }
    case 3:
      return { step, body: OnboardingStep3BodySchema.parse(body ?? {}) }
    default:
      return { step: 4, body: OnboardingStep4BodySchema.parse(body) }
  }
}
