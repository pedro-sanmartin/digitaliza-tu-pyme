import type { Logger } from 'pino'
import type { PrismaClient } from '../generated/prisma/client.js'
import type { MercadoPagoGateway } from '../modules/payments/mercadopago-gateway.js'
import { MercadoPagoService } from '../modules/payments/mercadopago.service.js'
import { PaymentsService } from '../modules/payments/payments.service.js'
import type { ReconcileResult } from '../modules/payments/payments.shared.js'
import type { WebpayGateway } from '../modules/payments/webpay-gateway.js'
import { PlansService } from '../modules/plans/plans.service.js'
import type { Clock } from '../shared/clock.js'
import { runJob, type JobRunResult } from './job-runner.js'

export const RECONCILE_PAYMENTS_JOB = 'conciliar-pagos'

/**
 * Conciliación de pagos (specs 4B-1 y 4C-1): cierra los pendientes con más de 10 minutos según su estado en
 * Transbank (`status`) o en Mercado Pago (búsqueda por `external_reference`); un pago aprobado activa el
 * plan. Las filas afectadas son los pagos cerrados; un pago con el que la pasarela falla deja la ejecución
 * en `error` con su id, y los demás siguen.
 */
export function reconcilePayments(deps: {
  db: PrismaClient
  logger: Logger
  clock: Clock
  gateway: WebpayGateway
  mercadoPago: MercadoPagoGateway
}): Promise<JobRunResult> {
  const plans = new PlansService({ db: deps.db, clock: deps.clock })
  const common = { db: deps.db, clock: deps.clock, logger: deps.logger, plans }
  // La conciliación no crea pagos: no necesita las URLs de retorno ni el secreto del webhook.
  const webpay = new PaymentsService({ ...common, gateway: deps.gateway, returnUrl: '' })
  const mercadoPago = new MercadoPagoService({
    ...common,
    gateway: deps.mercadoPago,
    returnUrl: '',
    notificationUrl: null,
    webhookSecret: null,
  })
  return runJob(deps, RECONCILE_PAYMENTS_JOB, async () => {
    const results: [string, ReconcileResult][] = [
      ['webpay', await webpay.reconcile()],
      ['mercadopago', await mercadoPago.reconcile()],
    ]
    for (const [gateway, result] of results) {
      deps.logger.info({ job: RECONCILE_PAYMENTS_JOB, gateway, closed: result.closed, approved: result.approved }, 'pagos conciliados')
    }
    return {
      affectedRows: results.reduce((sum, [, result]) => sum + result.closed, 0),
      errors: results.flatMap(([, result]) => result.failures.map((failure) => `pago ${failure.paymentId}: ${failure.message}`)),
    }
  })
}
