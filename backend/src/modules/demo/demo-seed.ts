import { randomBytes, randomUUID } from 'node:crypto'
import bcrypt from 'bcrypt'
import type { PrismaClient } from '../../generated/prisma/client.js'
import type { Clock } from '../../shared/clock.js'
import { AuthService } from '../auth/auth.service.js'
import { RegisterBodySchema } from '../auth/auth.schemas.js'
import {
  ACTIVE_ORDERS,
  DEMO_CATEGORIES,
  DEMO_PRODUCTS,
  DEMO_STORE,
  DEMO_SUPPORT_USER,
  DEMO_TICKETS,
  DEMO_TIME_ZONE,
  DEMO_USER,
  DEMO_WHATSAPP,
  PRICE_BY_KEY,
  orderTotal,
  type Channel,
  type DemoOrderItem,
  type OrderStatus,
  type ProductKey,
} from './demo-data.js'
import { seededRandom } from './random.js'
import { buildSalesHistory } from './sales-history.js'
import { addDays, calendarDateIn, startOfDay, zonedInstant, type CalendarDate } from '../../shared/zoned-time.js'

/**
 * Seed de la demo "Panadería Doña Rosa" (spec 0E-1). Restablece la tienda demo y su usuaria
 * (decisión 2.a) sin tocar otros datos; las fechas son relativas a `clock()` en hora de Chile (3.a).
 */

const HISTORY_SEED = 20_261_217

export interface SeedEnv {
  NODE_ENV?: string
  DEMO_MODE?: string
}

export class SeedRefusedError extends Error {}

/** `.cursorrules` §6: solo en desarrollo o con `DEMO_MODE=true`; nunca en producción por error. */
export function assertSeedAllowed(env: SeedEnv): void {
  if (env.NODE_ENV === 'production' && env.DEMO_MODE !== 'true') {
    throw new SeedRefusedError('El seed demo no corre con NODE_ENV=production salvo que DEMO_MODE=true.')
  }
}

export interface SeedOptions {
  password: string
  /** Contraseña de la cuenta de soporte (spec 4D-1); por defecto la misma de la demo. */
  supportPassword?: string
  bcryptRounds: number
  clock: Clock
}

export interface SeedSummary {
  userId: string
  storeId: string
  products: number
  orders: number
  activeOrderCodes: string[]
}

interface PlannedOrder {
  customer: string
  channel: Channel
  status: OrderStatus
  items: DemoOrderItem[]
  createdAt: Date
}

const MINUTE = 60_000

/** Reparte `count` instantes de forma pareja entre `start` y `end`. */
function spread(start: Date, end: Date, count: number): Date[] {
  const span = end.getTime() - start.getTime()
  return Array.from({ length: count }, (_, index) => new Date(start.getTime() + Math.round((span * (index + 1)) / (count + 1))))
}

/** Pedidos de todo el período con su hora: días pasados de 08:00 a 20:00; hoy, hasta el momento del seed. */
function planOrders(now: Date): PlannedOrder[] {
  const today = calendarDateIn(now, DEMO_TIME_ZONE)
  const deliveredToday = ACTIVE_ORDERS.filter((order) => order.status === 'entregado').reduce(
    (sum, order) => sum + orderTotal(order.items),
    0,
  )
  const history = buildSalesHistory(seededRandom(HISTORY_SEED), deliveredToday)
  const planned: PlannedOrder[] = []

  history.forEach((dayOrders, index) => {
    const offset = index - (history.length - 1)
    const date: CalendarDate = addDays(today, offset)
    const entries = [
      ...dayOrders.map((order) => ({ ...order, status: 'entregado' as const })),
      // Los pedidos activos de P6 son los últimos de hoy.
      ...(offset === 0 ? ACTIVE_ORDERS.map((order) => ({ ...order, items: [...order.items] })) : []),
    ]
    let start: Date
    let end: Date
    if (offset < 0) {
      start = zonedInstant(date, 8 * 60, DEMO_TIME_ZONE)
      end = zonedInstant(date, 20 * 60, DEMO_TIME_ZONE)
    } else {
      // Hoy: entre el inicio del día (o las 08:00 si ya pasaron) y unos minutos antes del seed.
      const dayStart = startOfDay(date, DEMO_TIME_ZONE)
      const elapsed = now.getTime() - dayStart.getTime()
      start = new Date(dayStart.getTime() + Math.min(8 * 60 * MINUTE, elapsed * 0.1))
      end = new Date(now.getTime() - Math.min(10 * MINUTE, elapsed * 0.05))
    }
    const times = spread(start, end, entries.length)
    entries.forEach((entry, position) => {
      planned.push({ ...entry, createdAt: times[position] ?? end })
    })
  })
  return planned
}

/** Borra la tienda demo y su usuaria (decisión 2.a). Se niega si el correo o el slug son de otra cuenta. */
async function removeExistingDemo(db: PrismaClient): Promise<void> {
  const [user, store] = await Promise.all([
    db.user.findUnique({ where: { email: DEMO_USER.email }, select: { id: true, store: { select: { slug: true } } } }),
    db.store.findUnique({ where: { slug: DEMO_STORE.slug }, select: { id: true, userId: true } }),
  ])
  if (store && store.userId !== user?.id) {
    throw new SeedRefusedError(`El slug "${DEMO_STORE.slug}" pertenece a otra cuenta: el seed no la toca.`)
  }
  if (user?.store && user.store.slug !== DEMO_STORE.slug) {
    throw new SeedRefusedError(`${DEMO_USER.email} tiene otra tienda: el seed no la toca.`)
  }
  await db.$transaction(async (tx) => {
    if (store) {
      const storeId = store.id
      await tx.order.deleteMany({ where: { storeId } }) // el detalle se borra en cascada
      await tx.product.deleteMany({ where: { storeId } }) // inventario y movimientos en cascada
      await tx.category.deleteMany({ where: { storeId } })
      await tx.subscription.deleteMany({ where: { storeId } })
      await tx.supportTicket.deleteMany({ where: { storeId } })
      await tx.npsSurvey.deleteMany({ where: { storeId } })
      await tx.store.delete({ where: { id: storeId } })
    }
    if (user) {
      await tx.supportTicket.deleteMany({ where: { userId: user.id } })
      await tx.npsSurvey.deleteMany({ where: { userId: user.id } })
      await tx.user.delete({ where: { id: user.id } }) // sesiones en cascada; la auditoría queda sin actor
    }
  })
}

/** Crea la usuaria con el registro de 0C-1 (política de contraseña, bcrypt, consentimiento y auditoría). */
async function registerDemoUser(db: PrismaClient, options: SeedOptions): Promise<string> {
  const auth = new AuthService(
    db,
    {
      // El seed no entrega tokens: la sesión que abre el registro se borra enseguida. Vida larga porque
      // la BD fecha la sesión con su propia hora y el reloj del seed puede ser otro (CHECK expira_en > creado_en).
      accessSecret: randomBytes(32).toString('hex'),
      refreshSecret: randomBytes(32).toString('hex'),
      accessTtlSeconds: 60,
      refreshTtlSeconds: 365 * 24 * 60 * 60,
      bcryptRounds: options.bcryptRounds,
    },
    options.clock,
  )
  const body = RegisterBodySchema.parse({ ...DEMO_USER, password: options.password, acceptPrivacy: true })
  const { user } = await auth.register(body, { ip: undefined, userAgent: 'seed-demo', correlationId: randomUUID() })
  await db.session.deleteMany({ where: { userId: user.id } })
  // El WhatsApp de la tienda es el celular de su dueña (spec 1B-1); el registro no lo pide.
  await db.user.update({ where: { id: user.id }, data: { phone: DEMO_WHATSAPP } })
  return user.id
}

/**
 * Cuenta `admin_plataforma` de la demo (spec 4D-1): se crea o se restablece (contraseña, rol y activa).
 * No usa el registro: ese flujo crea siempre `admin_tienda`.
 */
async function ensureSupportUser(db: PrismaClient, options: SeedOptions): Promise<void> {
  const passwordHash = await bcrypt.hash(options.supportPassword ?? options.password, options.bcryptRounds)
  const now = options.clock()
  await db.user.upsert({
    where: { email: DEMO_SUPPORT_USER.email },
    create: {
      ...DEMO_SUPPORT_USER,
      passwordHash,
      role: 'admin_plataforma',
      privacyConsent: true,
      privacyConsentAt: now,
    },
    update: { name: DEMO_SUPPORT_USER.name, passwordHash, role: 'admin_plataforma', active: true, failedLogins: 0, lockedUntil: null },
  })
}

export async function seedDemo(db: PrismaClient, options: SeedOptions): Promise<SeedSummary> {
  const now = options.clock()
  await removeExistingDemo(db)
  const userId = await registerDemoUser(db, options)
  await ensureSupportUser(db, options)
  const planned = planOrders(now).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())

  return db.$transaction(
    async (tx) => {
      const plan = await tx.plan.findUniqueOrThrow({ where: { code: DEMO_STORE.planCode } })
      const store = await tx.store.create({
        data: {
          userId,
          planId: plan.id,
          name: DEMO_STORE.name,
          slug: DEMO_STORE.slug,
          category: DEMO_STORE.category,
          description: DEMO_STORE.description,
          logoUrl: DEMO_STORE.logoUrl,
          onboardingStatus: 'completo',
          paymentMethods: [...DEMO_STORE.paymentMethods],
          createdAt: addMinutes(planned[0]?.createdAt ?? now, -60),
        },
      })
      await tx.subscription.create({ data: { storeId: store.id, planId: plan.id, status: 'activa', startsAt: store.createdAt } })

      const categoryIds = new Map<string, number>()
      for (const name of DEMO_CATEGORIES) {
        const category = await tx.category.create({ data: { storeId: store.id, name } })
        categoryIds.set(name, category.id)
      }

      const productIds = new Map<ProductKey, string>()
      for (const product of DEMO_PRODUCTS) {
        const created = await tx.product.create({
          data: {
            storeId: store.id,
            categoryId: categoryIds.get(product.category) ?? null,
            sku: product.sku,
            name: product.name,
            description: product.description,
            imageUrl: product.imageUrl,
            priceClp: product.priceClp,
            published: true,
            createdAt: store.createdAt,
            inventory: {
              create: {
                currentStock: product.stock,
                minimumStock: product.minimumStock,
                // La CHECK exige cantidad > 0 en una entrada: sin stock no hay carga inicial.
                movements:
                  product.stock > 0
                    ? { create: { type: 'entrada', quantity: product.stock, reason: 'Carga inicial (demo)', createdAt: store.createdAt } }
                    : undefined,
              },
            },
          },
        })
        productIds.set(product.key, created.id)
      }

      // Códigos correlativos por fecha (decisión 4.a): los activos de P6 quedan con los últimos números.
      const digits = Math.max(4, String(planned.length).length)
      const orders = planned.map((order, index) => ({ ...order, id: randomUUID(), code: `#${String(index + 1).padStart(digits, '0')}` }))
      await tx.order.createMany({
        data: orders.map((order) => {
          const total = orderTotal(order.items)
          return {
            id: order.id,
            storeId: store.id,
            orderCode: order.code,
            customerName: order.customer,
            channel: order.channel,
            subtotalClp: total,
            totalClp: total,
            status: order.status,
            createdAt: order.createdAt,
            // Spec 3A-1: un pedido entregado lleva su fecha de entrega (CHECK ventas_entregado_en_chk).
            deliveredAt: order.status === 'entregado' ? order.createdAt : null,
          }
        }),
      })
      await tx.orderItem.createMany({
        data: orders.flatMap((order) =>
          order.items.map((item) => {
            const unitPriceClp = PRICE_BY_KEY[item.product]
            const productId = productIds.get(item.product)
            if (!productId) throw new Error(`Producto demo desconocido: ${item.product}`)
            return { orderId: order.id, productId, quantity: item.quantity, unitPriceClp, subtotalClp: unitPriceClp * item.quantity }
          }),
        ),
      })

      // Tickets de ejemplo (spec 4D-1): uno abierto para la bandeja y uno resuelto con su respuesta.
      const support = await tx.user.findUniqueOrThrow({ where: { email: DEMO_SUPPORT_USER.email }, select: { id: true } })
      for (const ticket of DEMO_TICKETS) {
        const createdAt = addMinutes(now, -ticket.daysAgo * 24 * 60)
        await tx.supportTicket.create({
          data: {
            storeId: store.id,
            userId,
            subject: ticket.subject,
            category: ticket.category,
            description: ticket.description,
            status: ticket.status,
            reply: ticket.reply,
            repliedAt: ticket.reply ? addMinutes(createdAt, 90) : null,
            repliedById: ticket.reply ? support.id : null,
            createdAt,
            updatedAt: ticket.reply ? addMinutes(createdAt, 90) : createdAt,
          },
        })
      }

      return {
        userId,
        storeId: store.id,
        products: DEMO_PRODUCTS.length,
        orders: orders.length,
        activeOrderCodes: orders.slice(-ACTIVE_ORDERS.length).map((order) => order.code),
      }
    },
    { timeout: 60_000 },
  )
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MINUTE)
}
