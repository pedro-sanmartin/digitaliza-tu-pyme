import type { PrismaClient } from '../../generated/prisma/client.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { OrdersRepository } from '../orders/orders.repository.js'
import { placeOrder } from '../orders/place-order.js'
import { PAYMENT_METHODS, STORE_CATEGORIES, type PaymentMethod, type StoreCategory } from '../stores/stores.schemas.js'
import { StorefrontRepository } from './storefront.repository.js'
import type { PublicStoreDto, StorefrontDto, StorefrontOrderBody, StorefrontOrderDto } from './storefront.schemas.js'

/** Vitrina pública (spec 3B-1, D-09): ver la tienda y pedir sin cuenta. */

export const STORE_NOT_FOUND = 'Tienda no encontrada'

const isCategory = (value: string | null): value is StoreCategory => value !== null && value in STORE_CATEGORIES
const isPaymentMethod = (value: string): value is PaymentMethod => (PAYMENT_METHODS as readonly string[]).includes(value)

export type VisibleStore = NonNullable<Awaited<ReturnType<StorefrontRepository['visibleStore']>>>

function toPublicStore(store: VisibleStore): PublicStoreDto {
  return {
    name: store.name,
    slug: store.slug,
    category: isCategory(store.category) ? { code: store.category, label: STORE_CATEGORIES[store.category] } : null,
    description: store.description,
    logoUrl: store.logoUrl,
    primaryColor: store.primaryColor,
    secondaryColor: store.secondaryColor,
    whatsapp: store.user.phone,
    paymentMethods: store.paymentMethods.filter(isPaymentMethod),
  }
}

export interface StorefrontServiceDeps {
  db: PrismaClient
  clock: Clock
}

export class StorefrontService {
  constructor(private readonly deps: StorefrontServiceDeps) {}

  /** Una tienda oculta responde igual que una inexistente (decisión 2). */
  async visible(slug: string): Promise<VisibleStore> {
    const store = await new StorefrontRepository(this.deps.db).visibleStore(slug)
    if (!store) throw new HttpError(404, STORE_NOT_FOUND)
    return store
  }

  async show(slug: string): Promise<StorefrontDto> {
    const repo = new StorefrontRepository(this.deps.db)
    const store = await this.visible(slug)
    const [categories, products] = await Promise.all([repo.categories(store.id), repo.products(store.id)])
    return { store: toPublicStore(store), categories, products }
  }

  /**
   * Pedido web (decisión 3) en una tienda ya resuelta con `visible`: Nuevo, canal `web`, solo productos
   * publicados y sin datos del cliente en la auditoría.
   */
  async order(store: VisibleStore, body: StorefrontOrderBody, correlationId: string): Promise<StorefrontOrderDto> {
    const placed = await placeOrder(this.deps.db, this.deps.clock, {
      storeId: store.id,
      actorId: null,
      correlationId,
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      customerEmail: body.customerEmail,
      channel: 'web',
      items: body.items,
      onlyPublished: true,
      unavailableMessage: 'Este producto ya no está disponible.',
    })
    const lines = await new OrdersRepository(this.deps.db).lines(placed.id)
    const publicStore = toPublicStore(store)
    return {
      order: {
        orderCode: placed.orderCode,
        createdAt: placed.createdAt.toISOString(),
        customerName: body.customerName,
        lines: lines.map(({ name, quantity, unitPriceClp, subtotalClp }) => ({ name, quantity, unitPriceClp, subtotalClp })),
        totalClp: placed.totalClp,
      },
      store: {
        name: publicStore.name,
        slug: publicStore.slug,
        whatsapp: publicStore.whatsapp,
        paymentMethods: publicStore.paymentMethods,
      },
    }
  }
}
