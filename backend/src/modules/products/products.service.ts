import type { PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import { HttpError } from '../../shared/http/problem.js'
import type { Actor } from '../../shared/auth/actor.js'
import { ProductsRepository, type ProductRecord } from './products.repository.js'
import type { CreateProductBody, ProductDto } from './products.schemas.js'

/** Alta de productos (spec 1B-1, decisión 5). 2A-1 agrega imagen, lista, edición y filtros. */

const toProductDto = (product: ProductRecord): ProductDto => ({
  id: product.id,
  name: product.name,
  priceClp: product.priceClp,
  categoryId: product.categoryId,
  published: product.published,
  stock: { current: product.inventory?.currentStock ?? 0, minimum: product.inventory?.minimumStock ?? 0 },
  createdAt: product.createdAt.toISOString(),
})

export class ProductsService {
  constructor(private readonly db: PrismaClient) {}

  async create(actor: Actor, body: CreateProductBody): Promise<ProductDto> {
    const product = await this.db.$transaction(async (tx) => {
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
        throw new HttpError(404, 'No encontramos esa categoría.')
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
    return toProductDto(product)
  }
}
