import type { Logger } from 'pino'
import type { PrismaClient } from '../generated/prisma/client.js'
import { PaymentsService } from '../modules/payments/payments.service.js'
import type { WebpayGateway } from '../modules/payments/webpay-gateway.js'
import { PlansService } from '../modules/plans/plans.service.js'
import type { Clock } from '../shared/clock.js'
import { runJob, type JobRunResult } from './job-runner.js'

export const RECONCILE_PAYMENTS_JOB = 'conciliar-pagos'

/**
 * Conciliación de WebPay (spec 4B-1, decisión 4): cierra los pagos pendientes con más de 10 minutos según
 * su estado en Transbank; un pago aprobado activa el plan. Las filas afectadas son los pagos cerrados; un
 * pago con el que Transbank falla deja la ejecución en `error` con su id, y los demás siguen.
 */
export function reconcilePayments(deps: {
  db: PrismaClient
  logger: Logger
  clock: Clock
  gateway: WebpayGateway
}): Promise<JobRunResult> {
  const service = new PaymentsService({
    db: deps.db,
    clock: deps.clock,
    logger: deps.logger,
    gateway: deps.gateway,
    plans: new PlansService({ db: deps.db, clock: deps.clock }),
    // La conciliación no crea transacciones: no necesita la URL de retorno.
    returnUrl: '',
  })
  return runJob(deps, RECONCILE_PAYMENTS_JOB, async () => {
    const result = await service.reconcile()
    deps.logger.info({ job: RECONCILE_PAYMENTS_JOB, closed: result.closed, approved: result.approved }, 'pagos conciliados')
    return {
      affectedRows: result.closed,
      errors: result.failures.map((failure) => `pago ${failure.paymentId}: ${failure.message}`),
    }
  })
}
