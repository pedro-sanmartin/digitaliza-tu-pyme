import { randomUUID } from 'node:crypto'
import bcrypt from 'bcrypt'
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'
import type { Clock } from '../../shared/clock.js'
import { addDays, calendarDateIn, STORE_TIME_ZONE, zonedInstant } from '../../shared/zoned-time.js'
import { SeedRefusedError } from '../demo/demo-seed.js'
import { randomInt, seededRandom, weightedPick, type Random } from '../demo/random.js'
import { ADVANCED_PLAN, FREE_PLAN, termFrom } from '../plans/plans.rules.js'
import {
  PILOT_CUSTOMERS,
  PILOT_EMAIL_DOMAIN,
  PILOT_SLUG_SUFFIX,
  PILOT_STORES,
  type PilotStore,
  type PilotVolume,
} from './pilot-data.js'

/**
 * Semilla de las 20 tiendas de ejemplo (spec 5B-1, alcance 6): `npm run db:seed:piloto`.
 * Idempotente: borra y vuelve a crear solo las cuentas `@piloto.example`; no toca la demo ni otras cuentas.
 * Determinista: la misma semilla aleatoria da las mismas tiendas y pedidos; las fechas son relativas a `clock()`.
 */

const PILOT_RANDOM_SEED = 20_261_221
const DAY_MS = 86_400_000
const MINUTE_MS = 60_000
const HISTORY_DAYS = 30
const PLAN_PRICE_CLP = 9990

export interface PilotSeedOptions {
  password: string
  bcryptRounds: number
  clock: Clock
}

export interface PilotSeedSummary {
  stores: number
  products: number
  orders: number
  npsAnswers: number
  removed: number
}

export const pilotEmail = (store: Pick<PilotStore, 'key'>): string => `${store.key}@${PILOT_EMAIL_DOMAIN}`
export const pilotSlug = (store: Pick<PilotStore, 'key'>): string => `${store.key}${PILOT_SLUG_SUFFIX}`

const ORDERS_PER_DAY: Record<PilotVolume, readonly [number, number]> = { bajo: [0, 2], medio: [1, 4], alto: [3, 7] }
const CHANNELS = [['whatsapp', 5], ['web', 3], ['tienda_fisica', 2]] as const

/** Borra las cuentas de ejemplo anteriores. Se niega si un slug de ejemplo es de una cuenta que no lo es. */
async function removePilot(db: PrismaClient): Promise<number> {
  const users = await db.user.findMany({
    where: { email: { endsWith: `@${PILOT_EMAIL_DOMAIN}` } },
    select: { id: true, store: { select: { id: true } } },
  })
  const pilotUserIds = new Set(users.map((user) => user.id))
  const taken = await db.store.findMany({
    where: { slug: { in: PILOT_STORES.map(pilotSlug) } },
    select: { slug: true, userId: true },
  })
  const foreign = taken.find((store) => !pilotUserIds.has(store.userId))
  if (foreign) throw new SeedRefusedError(`El slug "${foreign.slug}" pertenece a otra cuenta: la semilla no la toca.`)

  const storeIds = users.flatMap((user) => (user.store ? [user.store.id] : []))
  const userIds = [...pilotUserIds]
  await db.$transaction(async (tx) => {
    const byStore = { storeId: { in: storeIds } }
    await tx.payment.deleteMany({ where: byStore })
    await tx.order.deleteMany({ where: byStore }) // el detalle se borra en cascada
    await tx.product.deleteMany({ where: byStore }) // inventario y movimientos en cascada
    await tx.category.deleteMany({ where: byStore })
    await tx.subscription.deleteMany({ where: byStore })
    await tx.supportTicket.deleteMany({ where: { OR: [byStore, { userId: { in: userIds } }] } })
    await tx.npsSurvey.deleteMany({ where: { OR: [byStore, { userId: { in: userIds } }] } })
    await tx.store.deleteMany({ where: { id: { in: storeIds } } })
    await tx.user.deleteMany({ where: { id: { in: userIds } } }) // sesiones en cascada; la auditoría queda sin actor
  })
  return users.length
}

/** Instantes de los pedidos de un día, de 09:00 a 20:00 en Chile; hoy, solo hasta unos minutos antes de `now`. */
function orderTimes(random: Random, daysAgo: number, count: number, now: Date): Date[] {
  const day = addDays(calendarDateIn(now, STORE_TIME_ZONE), -daysAgo)
  const times = Array.from({ length: count }, () => zonedInstant(day, randomInt(random, 9 * 60, 20 * 60), STORE_TIME_ZONE))
  return times.filter((time) => time.getTime() < now.getTime() - 10 * MINUTE_MS).sort((a, b) => a.getTime() - b.getTime())
}

/** Estado según la antigüedad: lo de hoy sigue en curso; lo anterior está casi todo entregado. */
function orderStatus(random: Random, daysAgo: number): 'nuevo' | 'en_preparacion' | 'despachado' | 'entregado' | 'cancelado' {
  if (daysAgo === 0) return weightedPick(random, [['nuevo', 3], ['en_preparacion', 2], ['entregado', 2]])
  if (daysAgo === 1) return weightedPick(random, [['despachado', 2], ['entregado', 5], ['cancelado', 1]])
  return weightedPick(random, [['entregado', 12], ['cancelado', 1]])
}

interface CreatedProduct {
  id: string
  priceClp: number
}

async function createOrders(
  tx: Prisma.TransactionClient,
  random: Random,
  storeId: string,
  volume: PilotVolume,
  products: CreatedProduct[],
  now: Date,
): Promise<number> {
  const [min, max] = ORDERS_PER_DAY[volume]
  const orders: Prisma.OrderCreateManyInput[] = []
  const items: Prisma.OrderItemCreateManyInput[] = []
  for (let daysAgo = HISTORY_DAYS - 1; daysAgo >= 0; daysAgo -= 1) {
    for (const createdAt of orderTimes(random, daysAgo, randomInt(random, min, max), now)) {
      const id = randomUUID()
      const lines = new Map<CreatedProduct, number>()
      for (let line = randomInt(random, 1, Math.min(3, products.length)); line > 0; line -= 1) {
        const product = products[randomInt(random, 0, products.length - 1)]
        if (product) lines.set(product, (lines.get(product) ?? 0) + randomInt(random, 1, 3))
      }
      let total = 0
      for (const [product, quantity] of lines) {
        total += product.priceClp * quantity
        items.push({ orderId: id, productId: product.id, quantity, unitPriceClp: product.priceClp, subtotalClp: product.priceClp * quantity })
      }
      const status = orderStatus(random, daysAgo)
      orders.push({
        id,
        storeId,
        orderCode: `#${String(orders.length + 1).padStart(4, '0')}`,
        customerName: PILOT_CUSTOMERS[randomInt(random, 0, PILOT_CUSTOMERS.length - 1)] ?? 'Cliente',
        channel: weightedPick(random, CHANNELS),
        subtotalClp: total,
        totalClp: total,
        status,
        createdAt,
        deliveredAt: status === 'entregado' ? new Date(createdAt.getTime() + 2 * 60 * MINUTE_MS) : null,
      })
    }
  }
  // Un pedido entregado de hoy puede quedar con entrega futura: se acota a `now`.
  for (const order of orders) {
    if (order.deliveredAt instanceof Date && order.deliveredAt > now) order.deliveredAt = now
  }
  await tx.order.createMany({ data: orders })
  await tx.orderItem.createMany({ data: items })
  return orders.length
}

/** Pago aprobado del Plan Emprendedor por 1 mes (como lo deja WebPay o Mercado Pago en modo prueba). */
function approvedPayment(index: number, storeId: string, subscriptionId: string, planId: number, paidAt: Date, userId: string) {
  const gateway = index % 2 === 0 ? 'webpay' : 'mercadopago'
  return {
    storeId,
    subscriptionId,
    planId,
    months: 1,
    createdById: userId,
    gateway,
    externalReference: `piloto-${randomUUID()}`,
    buyOrder: `PIL${String(index).padStart(2, '0')}${paidAt.getTime().toString(36)}`.slice(0, 26),
    gatewayPaymentId: gateway === 'mercadopago' ? `piloto-${index}-${paidAt.getTime()}` : null,
    amountClp: PLAN_PRICE_CLP,
    status: 'aprobado',
    reconciled: true,
    authorizationCode: '1213',
    responseCode: 0,
    detail: 'Pago de ejemplo (tiendas piloto)',
    paidAt,
    createdAt: paidAt,
    updatedAt: paidAt,
  }
}

/** Suscripciones y pagos según el perfil; devuelve el plan vigente de la tienda. */
async function createPlanHistory(
  tx: Prisma.TransactionClient,
  profile: PilotStore,
  index: number,
  ids: { storeId: string; userId: string; freeId: number; paidId: number },
  createdAt: Date,
  random: Random,
  now: Date,
): Promise<number> {
  const { storeId, userId, freeId, paidId } = ids
  if (profile.plan === 'gratuito') {
    await tx.subscription.create({ data: { storeId, planId: freeId, status: 'activa', startsAt: createdAt } })
    return freeId
  }
  // Pagó hace 3 a 25 días (vigente) o hace 40 a 50 (vencido, ya de vuelta en el gratuito).
  const daysAgo = profile.plan === 'emprendedor' ? randomInt(random, 3, 25) : randomInt(random, 40, 50)
  const paidAt = new Date(Math.max(createdAt.getTime() + DAY_MS, now.getTime() - daysAgo * DAY_MS))
  await tx.subscription.create({ data: { storeId, planId: freeId, status: 'cancelada', startsAt: createdAt, endsAt: paidAt } })
  const { endsAt } = termFrom(paidAt, 1)
  const expired = profile.plan === 'vencido'
  const paid = await tx.subscription.create({
    data: { storeId, planId: paidId, status: expired ? 'vencida' : 'activa', startsAt: paidAt, endsAt },
  })
  await tx.payment.create({ data: approvedPayment(index, storeId, paid.id, paidId, paidAt, userId) })
  if (!expired) return paidId
  await tx.subscription.create({ data: { storeId, planId: freeId, status: 'activa', startsAt: endsAt } })
  return freeId
}

export async function seedPilot(db: PrismaClient, options: PilotSeedOptions): Promise<PilotSeedSummary> {
  const now = options.clock()
  const removed = await removePilot(db)
  const random = seededRandom(PILOT_RANDOM_SEED)
  // Una sola contraseña para todas las cuentas de ejemplo: un hash basta (bcrypt es lento a propósito).
  const passwordHash = await bcrypt.hash(options.password, options.bcryptRounds)
  const summary: PilotSeedSummary = { stores: 0, products: 0, orders: 0, npsAnswers: 0, removed }

  await db.$transaction(
    async (tx) => {
      const [free, paid] = await Promise.all([
        tx.plan.findUniqueOrThrow({ where: { code: FREE_PLAN } }),
        tx.plan.findUniqueOrThrow({ where: { code: ADVANCED_PLAN } }),
      ])
      for (const [index, profile] of PILOT_STORES.entries()) {
        // Las tiendas que terminaron el onboarding llevan más tiempo; las que van a medias se registraron hace poco.
        const ageDays = profile.onboarding === 'completo' ? randomInt(random, 35, 60) : randomInt(random, 2, 12)
        const createdAt = new Date(now.getTime() - ageDays * DAY_MS)
        const user = await tx.user.create({
          data: {
            name: profile.owner,
            email: pilotEmail(profile),
            passwordHash,
            phone: `+5690000${String(index + 1).padStart(4, '0')}`,
            role: 'admin_tienda',
            privacyConsent: true,
            privacyConsentAt: createdAt,
            createdAt,
          },
        })
        const store = await tx.store.create({
          data: {
            userId: user.id,
            planId: free.id,
            name: profile.name,
            slug: pilotSlug(profile),
            category: profile.category,
            description: profile.description,
            onboardingStatus: profile.onboarding,
            paymentMethods: profile.onboarding === 'completo' ? ['efectivo', 'transferencia'] : [],
            createdAt,
          },
        })
        const planId = await createPlanHistory(
          tx,
          profile,
          index,
          { storeId: store.id, userId: user.id, freeId: free.id, paidId: paid.id },
          createdAt,
          random,
          now,
        )
        if (planId !== free.id) await tx.store.update({ where: { id: store.id }, data: { planId } })

        const products: CreatedProduct[] = []
        for (const [position, [name, priceClp]] of profile.products.entries()) {
          const published = position < profile.published
          const stock = randomInt(random, 0, 40)
          const product = await tx.product.create({
            data: {
              storeId: store.id,
              name,
              priceClp,
              published,
              createdAt,
              inventory: {
                create: {
                  currentStock: stock,
                  minimumStock: 5,
                  movements: stock > 0 ? { create: { type: 'entrada', quantity: stock, reason: 'Carga inicial (ejemplo)', createdAt } } : undefined,
                },
              },
            },
          })
          if (published) products.push({ id: product.id, priceClp })
        }
        summary.products += profile.products.length

        // Solo una tienda con la vitrina lista (onboarding completo y productos publicados) recibe pedidos.
        if (profile.onboarding === 'completo' && products.length > 0) {
          summary.orders += await createOrders(tx, random, store.id, profile.volume, products, now)
        }
        if (profile.nps !== null) {
          await tx.npsSurvey.create({
            data: {
              storeId: store.id,
              userId: user.id,
              score: profile.nps,
              comment: profile.npsComment ?? null,
              // Respondió en los últimos 10 días, pero nunca antes de registrarse.
              createdAt: new Date(
                Math.max(createdAt.getTime() + 60 * MINUTE_MS, now.getTime() - randomInt(random, 1, 10) * DAY_MS),
              ),
            },
          })
          summary.npsAnswers += 1
        }
        summary.stores += 1
      }
    },
    { timeout: 120_000 },
  )
  return summary
}
