import type { Logger } from 'pino'
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import type { ImageStorage } from '../../shared/images/image-storage.js'
import { discardImage, verifyImageUrl } from '../../shared/images/image-verifier.js'
import { ProductsRepository, type ProductChanges, type ProductRecord, type StorePlan } from './products.repository.js'
import {
  PAGE_SIZE,
  stockStatus,
  type CreateProductBody,
  type ListProductsQuery,
  type ProductDto,
  type ProductListDto,
  type UpdateProductBody,
} from './products.schemas.js'

/** Catálogo de productos (spec 1B-1 alta mínima; spec 2A-1 lista, detalle, edición y borrado). */

const SALES_WINDOW_MS = 30 * 24 * 60 * 60 * 1000
const NO_STORE = 'Crea tu tienda antes de administrar productos.'
const NOT_FOUND = 'No encontramos ese producto.'
const CATEGORY_NOT_FOUND = 'No encontramos esa categoría.'
const HAS_SALES = 'Este producto tiene ventas: ocúltalo de tu vitrina en vez de eliminarlo.'
const SKU_TAKEN = 'Ya tienes un producto con ese SKU.'

/** Campos editables que se auditan con su valor anterior y nuevo (alcance 10). */
const AUDITED_FIELDS = ['name', 'description', 'priceClp', 'sku', 'categoryId', 'imageUrl', 'published'] as const

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002'
}

const skuTaken = () => new HttpError(409, SKU_TAKEN, [{ path: 'sku', message: SKU_TAKEN, code: 'custom' }])

function toProductDto(product: ProductRecord, soldLast30Days: number, hasSales: boolean): ProductDto {
  const current = product.inventory?.currentStock ?? 0
  const minimum = product.inventory?.minimumStock ?? 0
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    priceClp: product.priceClp,
    imageUrl: product.imageUrl,
    published: product.published,
    category: product.category,
    categoryId: product.categoryId,
    description: product.description,
    stock: { current, minimum, status: stockStatus(current, minimum) },
    soldLast30Days,
    hasSales,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  }
}

export interface ProductsServiceDeps {
  db: PrismaClient
  clock: Clock
  logger: Logger
  images: ImageStorage | null
}

export class ProductsService {
  constructor(private readonly deps: ProductsServiceDeps) {}

  /** Inicio de la ventana de "Más vendidos" (decisión 4: últimos 30 días). */
  private since(): Date {
    return new Date(this.deps.clock().getTime() - SALES_WINDOW_MS)
  }

  /** Tienda del usuario (sin bloqueo); 409 si todavía no la crea. */
  private async storeOf(repo: ProductsRepository, userId: string): Promise<StorePlan> {
    const store = await repo.storeOfUser(userId)
    if (!store) throw new HttpError(409, NO_STORE)
    return store
  }

  async list(actor: Actor, query: ListProductsQuery): Promise<ProductListDto> {
    const repo = new ProductsRepository(this.deps.db)
    const store = await this.storeOf(repo, actor.userId)
    const [{ rows, total }, used] = await Promise.all([
      repo.list(store.id, query, this.since()),
      repo.countProducts(store.id),
    ])
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        sku: row.sku,
        priceClp: row.priceClp,
        imageUrl: row.imageUrl,
        published: row.published,
        category:
          row.categoryId === null || row.categoryName === null ? null : { id: row.categoryId, name: row.categoryName },
        stock: {
          current: row.currentStock,
          minimum: row.minimumStock,
          status: stockStatus(row.currentStock, row.minimumStock),
        },
        soldLast30Days: row.sold,
      })),
      pagination: { page: query.pagina, pageSize: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) },
      usage: { used, limit: store.productLimit, planName: store.planName },
    }
  }

  async get(actor: Actor, id: string): Promise<ProductDto> {
    const repo = new ProductsRepository(this.deps.db)
    const store = await this.storeOf(repo, actor.userId)
    const product = await repo.findOwned(id, store.id)
    if (!product) throw new HttpError(404, NOT_FOUND)
    return this.withSales(repo, product, store.id)
  }

  async create(actor: Actor, body: CreateProductBody): Promise<ProductDto> {
    // La foto se revisa en Cloudinary antes de la transacción, para no bloquear la tienda durante la llamada.
    if (body.imageUrl !== null) {
      const store = await this.storeOf(new ProductsRepository(this.deps.db), actor.userId)
      await verifyImageUrl(this.deps.images, body.imageUrl, store.id)
    }

    try {
      const product = await this.deps.db.$transaction(async (tx) => {
        const repo = new ProductsRepository(tx)
        const store = await repo.lockStoreOfUser(actor.userId)
        if (!store) throw new HttpError(409, 'Crea tu tienda antes de agregar productos.')

        if (store.productLimit !== null && (await repo.countProducts(store.id)) >= store.productLimit) {
          throw new HttpError(
            409,
            `Llegaste al límite de ${store.productLimit} productos del ${store.planName}. Cambia de plan para agregar más.`,
          )
        }
        // Una categoría de otra tienda responde igual que una inexistente (acceso a recursos ajenos).
        if (body.categoryId !== null && !(await repo.categoryBelongsTo(body.categoryId, store.id))) {
          throw new HttpError(404, CATEGORY_NOT_FOUND)
        }

        const created = await repo.create({ storeId: store.id, ...body })
        await recordAudit(tx, {
          action: 'product.create',
          entity: 'producto',
          entityId: created.id,
          actorId: actor.userId,
          storeId: store.id,
          newValue: { name: created.name, priceClp: created.priceClp, stock: body.stock, published: created.published },
          correlationId: actor.correlationId,
        })
        return created
      })
      return toProductDto(product, 0, false)
    } catch (error) {
      if (isUniqueViolation(error)) throw skuTaken()
      throw error
    }
  }

  async update(actor: Actor, id: string, body: UpdateProductBody): Promise<ProductDto> {
    const reader = new ProductsRepository(this.deps.db)
    const store = await this.storeOf(reader, actor.userId)
    // Solo se verifica una foto nueva: reenviar la que ya tiene (p. ej. las ilustraciones de la demo, que no
    // están en Cloudinary) no debe fallar ni consultar la nube (spec 5A-2, ajuste 3).
    if (body.imageUrl) {
      const current = await reader.findOwned(id, store.id)
      if (!current) throw new HttpError(404, NOT_FOUND)
      if (current.imageUrl !== body.imageUrl) await verifyImageUrl(this.deps.images, body.imageUrl, store.id)
    }

    let previousImage: string | null = null
    let updated: ProductRecord
    try {
      updated = await this.deps.db.$transaction(async (tx) => {
        const repo = new ProductsRepository(tx)
        const before = await repo.findOwned(id, store.id)
        if (!before) throw new HttpError(404, NOT_FOUND)
        if (
          body.categoryId !== undefined &&
          body.categoryId !== null &&
          !(await repo.categoryBelongsTo(body.categoryId, store.id))
        ) {
          throw new HttpError(404, CATEGORY_NOT_FOUND)
        }

        const changes: ProductChanges = {}
        const previousValue: Record<string, Prisma.InputJsonValue | null> = {}
        const newValue: Record<string, Prisma.InputJsonValue | null> = {}
        for (const field of AUDITED_FIELDS) {
          const next = body[field]
          if (next === undefined || next === before[field]) continue
          Object.assign(changes, { [field]: next })
          previousValue[field] = before[field]
          newValue[field] = next
        }
        if (Object.keys(changes).length === 0) return before

        const after = await repo.update(id, changes)
        await recordAudit(tx, {
          action: 'product.update',
          entity: 'producto',
          entityId: id,
          actorId: actor.userId,
          storeId: store.id,
          previousValue,
          newValue,
          correlationId: actor.correlationId,
        })
        if ('imageUrl' in changes) previousImage = before.imageUrl
        return after
      })
    } catch (error) {
      if (isUniqueViolation(error)) throw skuTaken()
      throw error
    }

    await discardImage(this.deps.images, previousImage, this.deps.logger, { productId: id })
    return this.withSales(reader, updated, store.id)
  }

  async remove(actor: Actor, id: string): Promise<void> {
    const reader = new ProductsRepository(this.deps.db)
    const store = await this.storeOf(reader, actor.userId)
    const removed = await this.deps.db.$transaction(async (tx) => {
      const repo = new ProductsRepository(tx)
      const product = await repo.findOwned(id, store.id)
      if (!product) throw new HttpError(404, NOT_FOUND)
      if (await repo.hasSales(id)) throw new HttpError(409, HAS_SALES)

      await repo.delete(id)
      await recordAudit(tx, {
        action: 'product.delete',
        entity: 'producto',
        entityId: id,
        actorId: actor.userId,
        storeId: store.id,
        previousValue: {
          name: product.name,
          sku: product.sku,
          priceClp: product.priceClp,
          stock: product.inventory?.currentStock ?? 0,
        },
        correlationId: actor.correlationId,
      })
      return product
    })
    await discardImage(this.deps.images, removed.imageUrl, this.deps.logger, { productId: id })
  }

  private async withSales(repo: ProductsRepository, product: ProductRecord, storeId: string): Promise<ProductDto> {
    const [sold, hasSales] = await Promise.all([
      repo.soldOf(product.id, storeId, this.since()),
      repo.hasSales(product.id),
    ])
    return toProductDto(product, sold, hasSales)
  }
}
