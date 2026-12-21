import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { assertReachable, COMPLETED, nextStatus, pendingStep } from './onboarding.js'
import { baseSlug, isReservedSlug, SLUG_MAX, slugCandidate, slugProblem } from './slug.js'
import { StoresRepository, type ProductCounts, type StoreRecord } from './stores.repository.js'
import {
  PAYMENT_METHODS,
  STORE_CATEGORIES,
  type CreateStoreBody,
  type OnboardingStatus,
  type OnboardingStep1Body,
  type OnboardingStep2Body,
  type OnboardingStep4Body,
  type PaymentMethod,
  type SlugAvailability,
  type StoreCategory,
  type StoreDto,
  type UpdateStoreBody,
} from './stores.schemas.js'

/** Reglas de tiendas y onboarding (spec 1B-1). Las rutas solo traducen HTTP ↔ este servicio. */

export const FREE_PLAN_CODE = 'gratuito'
const SLUG_ATTEMPTS = 5

const NO_STORE = 'Todavía no creas tu tienda.'
const STORE_EXISTS = 'Ya tienes una tienda. Continúa con su configuración.'

export type OnboardingStepBody =
  | { step: 1; body: OnboardingStep1Body }
  | { step: 2; body: OnboardingStep2Body }
  | { step: 3; body: { complete: boolean } }
  | { step: 4; body: OnboardingStep4Body }

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002'
}

const isCategory = (value: string | null): value is StoreCategory => value !== null && value in STORE_CATEGORIES
const isPaymentMethod = (value: string): value is PaymentMethod => (PAYMENT_METHODS as readonly string[]).includes(value)

export function toStoreDto(store: StoreRecord, products: ProductCounts): StoreDto {
  const step = pendingStep(store.onboardingStatus)
  const completed = step === COMPLETED
  return {
    id: store.id,
    name: store.name,
    slug: store.slug,
    category: isCategory(store.category) ? { code: store.category, label: STORE_CATEGORIES[store.category] } : null,
    whatsapp: store.user.phone,
    primaryColor: store.primaryColor,
    secondaryColor: store.secondaryColor,
    paymentMethods: store.paymentMethods.filter(isPaymentMethod),
    plan: store.plan,
    products,
    onboardingStatus: store.onboardingStatus as OnboardingStatus,
    onboardingStep: completed ? null : step,
    activated: completed && products.published > 0,
  }
}

export class StoresService {
  private readonly repo: StoresRepository

  constructor(
    private readonly db: PrismaClient,
    private readonly clock: Clock,
  ) {
    this.repo = new StoresRepository(db)
  }

  /** Paso 1: crea la tienda con slug único, plan gratuito y suscripción activa (decisión 1). */
  async create(actor: Actor, body: CreateStoreBody): Promise<StoreDto> {
    if (await this.repo.hasStore(actor.userId)) throw new HttpError(409, STORE_EXISTS)
    const plan = await this.repo.findPlanByCode(FREE_PLAN_CODE)
    if (!plan) throw new HttpError(500, 'Falta el plan gratuito en la base de datos.')

    const base = baseSlug(body.name)
    for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt += 1) {
      const slug = await this.freeSlug(base)
      try {
        await this.db.$transaction(async (tx) => {
          const repo = new StoresRepository(tx)
          const store = await repo.create({
            userId: actor.userId,
            planId: plan.id,
            name: body.name,
            slug,
            category: body.category,
            onboardingStatus: body.complete ? 'paso_2' : 'paso_1',
          })
          await repo.createSubscription(store.id, plan.id, this.clock())
          await repo.updateUserPhone(actor.userId, body.whatsapp)
          await recordAudit(tx, {
            action: 'store.create',
            entity: 'tienda',
            entityId: store.id,
            actorId: actor.userId,
            storeId: store.id,
            newValue: { name: body.name, slug, category: body.category, plan: FREE_PLAN_CODE },
            correlationId: actor.correlationId,
          })
        })
        return this.me(actor.userId)
      } catch (error) {
        if (!isUniqueViolation(error)) throw error
        // Otra solicitud ganó: o la tienda de este usuario ya existe, o alguien tomó el mismo slug.
        if (await this.repo.hasStore(actor.userId)) throw new HttpError(409, STORE_EXISTS)
      }
    }
    throw new HttpError(503, 'No pudimos crear tu tienda en este momento. Intenta nuevamente.')
  }

  async me(userId: string): Promise<StoreDto> {
    const store = await this.repo.findByUserId(userId)
    if (!store) throw new HttpError(404, NO_STORE)
    return toStoreDto(store, await this.repo.productCounts(store.id))
  }

  /** Guarda un paso y, con `complete`, avanza al siguiente (alcance 3). */
  async saveStep(actor: Actor, input: OnboardingStepBody): Promise<StoreDto> {
    const store = await this.repo.findByUserId(actor.userId)
    if (!store) throw new HttpError(404, NO_STORE)
    assertReachable(store.onboardingStatus, input.step)

    const data: Prisma.StoreUpdateInput = {}
    let paymentMethods = store.paymentMethods
    switch (input.step) {
      case 1:
        data.name = input.body.name
        data.category = input.body.category
        break
      case 2:
        if (input.body.primaryColor !== undefined) data.primaryColor = input.body.primaryColor
        if (input.body.secondaryColor !== undefined) data.secondaryColor = input.body.secondaryColor
        break
      case 4:
        if (input.body.paymentMethods !== undefined) {
          paymentMethods = input.body.paymentMethods
          data.paymentMethods = paymentMethods
        }
        break
    }

    const complete = input.body.complete
    if (complete && input.step === 3 && (await this.repo.productCounts(store.id)).total === 0) {
      throw new HttpError(409, 'Agrega al menos un producto para continuar.')
    }
    if (complete && input.step === 4 && paymentMethods.length === 0) {
      throw new HttpError(422, 'Revisa los campos marcados.', [
        { path: 'paymentMethods', message: 'Elige al menos una forma de recibir pagos.', code: 'too_small' },
      ])
    }

    const status = nextStatus(store.onboardingStatus, input.step, complete)
    if (status !== store.onboardingStatus) data.onboardingStatus = status
    const finished = status === 'completo' && store.onboardingStatus !== 'completo'

    await this.db.$transaction(async (tx) => {
      const repo = new StoresRepository(tx)
      if (Object.keys(data).length > 0) await repo.update(store.id, data)
      if (input.step === 1) await repo.updateUserPhone(actor.userId, input.body.whatsapp)
      if (finished) {
        await recordAudit(tx, {
          action: 'store.onboarding_complete',
          entity: 'tienda',
          entityId: store.id,
          actorId: actor.userId,
          storeId: store.id,
          previousValue: { onboardingStatus: store.onboardingStatus },
          newValue: { onboardingStatus: status },
          correlationId: actor.correlationId,
        })
      }
    })
    return this.me(actor.userId)
  }

  /** Edita la tienda desde "Mi cuenta" (spec 4D-1): nombre, rubro, WhatsApp y formas de pago, con auditoría. */
  async update(actor: Actor, body: UpdateStoreBody): Promise<StoreDto> {
    const store = await this.repo.findByUserId(actor.userId)
    if (!store) throw new HttpError(404, NO_STORE)
    const previous = {
      name: store.name,
      category: store.category,
      whatsapp: store.user.phone,
      paymentMethods: store.paymentMethods,
    }
    const next = { name: body.name, category: body.category, whatsapp: body.whatsapp, paymentMethods: body.paymentMethods }
    await this.db.$transaction(async (tx) => {
      const repo = new StoresRepository(tx)
      await repo.update(store.id, { name: body.name, category: body.category, paymentMethods: body.paymentMethods })
      await repo.updateUserPhone(actor.userId, body.whatsapp)
      await recordAudit(tx, {
        action: 'store.update',
        entity: 'tienda',
        entityId: store.id,
        actorId: actor.userId,
        storeId: store.id,
        previousValue: previous,
        newValue: next,
        correlationId: actor.correlationId,
      })
    })
    return this.me(actor.userId)
  }

  /** Disponibilidad de un enlace (para editarlo en 4D-1). Reservado o mal formado → 422. */
  async slugAvailability(userId: string, slug: string): Promise<SlugAvailability> {
    const problem = slugProblem(slug)
    if (problem) {
      const message =
        problem === 'reserved'
          ? 'Ese enlace está reservado. Elige otro.'
          : 'Usa entre 3 y 60 letras minúsculas, números o guiones (sin guion al inicio ni al final).'
      throw new HttpError(422, 'Revisa los campos marcados.', [{ path: 'slug', message, code: problem }])
    }
    const owner = await this.repo.findStoreIdBySlug(slug)
    if (!owner || owner.userId === userId) return { slug, available: true }
    return { slug, available: false, suggestion: await this.freeSlug(slug) }
  }

  /** Primer candidato libre: `base`, `base-2`, `base-3`… (saltando las palabras reservadas). */
  private async freeSlug(base: string): Promise<string> {
    // Con sufijo el base puede recortarse (máximo 60): se buscan los ocupados por un prefijo que cubra hasta `-999`.
    const taken = await this.repo.slugsStartingWith(base.slice(0, SLUG_MAX - 4))
    for (let n = 1; ; n += 1) {
      const candidate = slugCandidate(base, n)
      if (!taken.has(candidate) && !isReservedSlug(candidate)) return candidate
    }
  }
}
