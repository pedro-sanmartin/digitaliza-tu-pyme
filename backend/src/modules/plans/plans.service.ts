import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { PlansRepository, type PlanRow } from './plans.repository.js'
import {
  ADVANCED_PLAN,
  daysLeft,
  extendTerm,
  FREE_PLAN,
  isoDate,
  lastDayOf,
  MAX_TERM_MONTHS,
  noticeFor,
  productsToUnpublish,
  termFrom,
} from './plans.rules.js'
import type { MySubscriptionDto, PlanDto } from './plans.schemas.js'

/**
 * Planes y suscripciones (spec 4A-1). `activate` y `expire` son el único lugar que cambia el plan de una
 * tienda después de su alta; los usan el script del equipo, el job diario y, luego, los pagos (4B-1, 4C-1).
 */

export const NO_STORE = 'Crea tu tienda antes de ver tu plan.'
/** Ventana de "más vendidos" al decidir qué productos siguen publicados (decisión 3). */
const SALES_WINDOW_DAYS = 30

const toPlan = (plan: PlanRow): PlanDto => ({
  code: plan.code,
  name: plan.name,
  monthlyPriceClp: plan.monthlyPriceClp,
  productLimit: plan.productLimit,
  advancedReports: plan.advancedReports,
})

export interface ActivateInput {
  storeId: string
  months: number
  /** Por ahora solo el Plan Emprendedor tiene precio. */
  planCode?: string
  actorId?: string | null
  reason: string
  correlationId?: string
}

export interface ActivateResult {
  /** La suscripción que quedó vigente (la extendida o la nueva). */
  subscriptionId: string
  planName: string
  lastDay: string
  endsAt: Date
  extended: boolean
}

export interface ExpireResult {
  /** Suscripciones vencidas en esta pasada. */
  expired: number
  /** Productos que quedaron sin publicar en total. */
  unpublished: number
  /** Tiendas que fallaron, con el mensaje técnico (sin datos personales). */
  failures: { storeId: string; message: string }[]
}

export interface PlansServiceDeps {
  db: PrismaClient
  clock: Clock
}

export class PlansService {
  constructor(private readonly deps: PlansServiceDeps) {}

  async list(): Promise<PlanDto[]> {
    return (await new PlansRepository(this.deps.db).activePlans()).map(toPlan)
  }

  async mine(actor: Actor): Promise<MySubscriptionDto> {
    const repo = new PlansRepository(this.deps.db)
    const store = await repo.storeOfUser(actor.userId)
    if (!store) throw new HttpError(409, NO_STORE)
    const now = this.deps.clock()
    const [current, lastExpired] = await Promise.all([repo.currentSubscription(store.id), repo.lastExpired(store.id)])
    const paid = store.plan.monthlyPriceClp > 0
    const endsAt = current?.endsAt ?? null
    return {
      plan: toPlan(store.plan),
      subscription: {
        status: (current?.status ?? 'activa') as MySubscriptionDto['subscription']['status'],
        startsAt: (current?.startsAt ?? store.createdAt).toISOString(),
        endsAt: endsAt?.toISOString() ?? null,
        lastDay: endsAt ? isoDate(lastDayOf(endsAt)) : null,
        daysLeft: endsAt ? daysLeft(endsAt, now) : null,
      },
      notice: noticeFor({
        now,
        current: { paid, endsAt },
        lastExpired: lastExpired?.endsAt ? { endsAt: lastExpired.endsAt, planName: lastExpired.plan.name } : null,
      }),
    }
  }

  /** Activa (o renueva) un plan pagado por `months` meses calendario, con auditoría `plan.change`. */
  async activate(input: ActivateInput): Promise<ActivateResult> {
    return this.deps.db.$transaction((tx) => this.activateWith(tx, input))
  }

  /**
   * `activate` dentro de una transacción ya abierta: los pagos (spec 4B-1) aprueban el pago y extienden
   * el plan en la misma transacción.
   */
  async activateWith(tx: Prisma.TransactionClient, input: ActivateInput): Promise<ActivateResult> {
    const planCode = input.planCode ?? ADVANCED_PLAN
    if (!Number.isInteger(input.months) || input.months < 1 || input.months > MAX_TERM_MONTHS) {
      throw new HttpError(422, `Los meses deben ser un número entero entre 1 y ${MAX_TERM_MONTHS}.`)
    }
    const now = this.deps.clock()
    const repo = new PlansRepository(tx)
    const plan = await repo.planByCode(planCode)
    if (!plan || !plan.active || plan.monthlyPriceClp <= 0) throw new HttpError(422, 'Ese plan no se puede activar.')
    await repo.lockStore(input.storeId)
    const current = await repo.currentSubscription(input.storeId)
    const previousPlan = current ? await repo.planById(current.planId) : null
    const previous = current
      ? { plan: previousPlan?.code ?? String(current.planId), endsAt: current.endsAt?.toISOString() ?? null }
      : null

    const renewing = current !== null && current.planId === plan.id && current.endsAt !== null && current.endsAt > now
    let term
    let subscriptionId: string
    if (renewing && current.endsAt) {
      term = extendTerm(current.endsAt, input.months)
      await repo.extendSubscription(current.id, term.endsAt)
      subscriptionId = current.id
    } else {
      term = termFrom(now, input.months)
      if (current) await repo.closeSubscription(current.id, 'cancelada', now)
      subscriptionId = await repo.openSubscription(input.storeId, plan.id, now, term.endsAt)
    }

    await recordAudit(tx, {
      action: 'plan.change',
      entity: 'tienda',
      entityId: input.storeId,
      actorId: input.actorId ?? null,
      storeId: input.storeId,
      ...(previous && { previousValue: previous }),
      newValue: { plan: plan.code, endsAt: term.endsAt.toISOString(), months: input.months, renewal: renewing },
      reason: input.reason,
      ...(input.correlationId && { correlationId: input.correlationId }),
    })
    return { subscriptionId, planName: plan.name, lastDay: isoDate(term.lastDay), endsAt: term.endsAt, extended: renewing }
  }

  /**
   * Vence los planes pagados con término pasado (job diario, STACK §9): la tienda vuelve al gratuito y, si
   * tiene más productos publicados que su límite, siguen publicados los más vendidos (decisión 3). Una
   * transacción por tienda: si una falla, las demás siguen. Idempotente.
   */
  async expire(): Promise<ExpireResult> {
    const { db } = this.deps
    const now = this.deps.clock()
    const free = await new PlansRepository(db).planByCode(FREE_PLAN)
    if (!free) throw new Error(`No existe el plan "${FREE_PLAN}".`)
    const due = await new PlansRepository(db).expiredActive(now)
    const since = new Date(now.getTime() - SALES_WINDOW_DAYS * 86_400_000)
    const result: ExpireResult = { expired: 0, unpublished: 0, failures: [] }

    for (const subscription of due) {
      try {
        const unpublished = await db.$transaction(async (tx) => {
          const repo = new PlansRepository(tx)
          await repo.lockStore(subscription.storeId)
          // Otra ejecución (o una renovación) pudo cambiarla mientras tanto.
          const current = await repo.currentSubscription(subscription.storeId)
          if (current?.id !== subscription.id) return null
          const endsAt = subscription.endsAt ?? now
          await repo.closeSubscription(subscription.id, 'vencida', endsAt)
          await repo.openSubscription(subscription.storeId, free.id, now, null)
          const ids = productsToUnpublish(await repo.publishedWithSales(subscription.storeId, since), free.productLimit)
          await repo.unpublish(subscription.storeId, ids)
          await recordAudit(tx, {
            action: 'plan.expire',
            entity: 'tienda',
            entityId: subscription.storeId,
            actorId: null,
            storeId: subscription.storeId,
            previousValue: { plan: subscription.plan.code, endsAt: endsAt.toISOString() },
            newValue: { plan: FREE_PLAN, lastDay: isoDate(lastDayOf(endsAt)), unpublished: ids.length, unpublishedIds: ids },
            reason: 'Venció el plan',
          })
          return ids.length
        })
        if (unpublished !== null) {
          result.expired += 1
          result.unpublished += unpublished
        }
      } catch (error) {
        result.failures.push({ storeId: subscription.storeId, message: error instanceof Error ? error.message : String(error) })
      }
    }
    return result
  }
}
