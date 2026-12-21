import type { Logger } from 'pino'
import type { PrismaClient } from '../generated/prisma/client.js'
import { PlansService } from '../modules/plans/plans.service.js'
import type { Clock } from '../shared/clock.js'
import { runJob, type JobRunResult } from './job-runner.js'

export const EXPIRE_SUBSCRIPTIONS_JOB = 'vencer-suscripciones'

/**
 * Job diario de vencimiento (spec 4A-1, STACK §9): los planes pagados con término pasado vuelven al
 * gratuito. Las filas afectadas son las suscripciones vencidas; una tienda que falla deja la ejecución en
 * `error` con su id y el mensaje técnico, y las demás siguen.
 */
export function expireSubscriptions(deps: { db: PrismaClient; logger: Logger; clock: Clock }): Promise<JobRunResult> {
  const service = new PlansService({ db: deps.db, clock: deps.clock })
  return runJob(deps, EXPIRE_SUBSCRIPTIONS_JOB, async () => {
    const result = await service.expire()
    deps.logger.info({ job: EXPIRE_SUBSCRIPTIONS_JOB, expired: result.expired, unpublished: result.unpublished }, 'suscripciones vencidas')
    return {
      affectedRows: result.expired,
      errors: result.failures.map((failure) => `tienda ${failure.storeId}: ${failure.message}`),
    }
  })
}
