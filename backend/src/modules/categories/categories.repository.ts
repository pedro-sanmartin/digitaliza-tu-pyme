import type { Prisma } from '../../generated/prisma/client.js'

/** Acceso a datos de categorías, siempre dentro de la tienda dueña. */

const CATEGORY_SELECT = { id: true, name: true, _count: { select: { products: true } } } as const

export type CategoryRecord = Prisma.CategoryGetPayload<{ select: typeof CATEGORY_SELECT }>

export class CategoriesRepository {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  async storeIdOfUser(userId: string): Promise<string | null> {
    return (await this.tx.store.findUnique({ where: { userId }, select: { id: true } }))?.id ?? null
  }

  list(storeId: string): Promise<CategoryRecord[]> {
    return this.tx.category.findMany({ where: { storeId }, select: CATEGORY_SELECT, orderBy: { name: 'asc' } })
  }

  findOwned(id: number, storeId: string): Promise<CategoryRecord | null> {
    return this.tx.category.findFirst({ where: { id, storeId }, select: CATEGORY_SELECT })
  }

  /** Otra categoría de la tienda con el mismo nombre, sin distinguir mayúsculas. */
  async nameTaken(storeId: string, name: string, exceptId?: number): Promise<boolean> {
    const count = await this.tx.category.count({
      where: { storeId, name: { equals: name, mode: 'insensitive' }, ...(exceptId !== undefined && { id: { not: exceptId } }) },
    })
    return count > 0
  }

  create(storeId: string, name: string): Promise<CategoryRecord> {
    return this.tx.category.create({ data: { storeId, name }, select: CATEGORY_SELECT })
  }

  rename(id: number, name: string): Promise<CategoryRecord> {
    return this.tx.category.update({ where: { id }, data: { name }, select: CATEGORY_SELECT })
  }

  /** Sus productos quedan sin categoría (FK `ON DELETE SET NULL`). */
  async delete(id: number): Promise<void> {
    await this.tx.category.delete({ where: { id } })
  }
}
