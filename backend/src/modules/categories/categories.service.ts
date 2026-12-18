import type { PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Actor } from '../../shared/auth/actor.js'
import { HttpError } from '../../shared/http/problem.js'
import { CategoriesRepository, type CategoryRecord } from './categories.repository.js'
import type { CategoryBody, CategoryDto } from './categories.schemas.js'

/** Categorías de la tienda (spec 2A-1, alcance 6; decisión 6). */

const NO_STORE = 'Crea tu tienda antes de administrar categorías.'
const NOT_FOUND = 'No encontramos esa categoría.'
const NAME_TAKEN = 'Ya tienes una categoría con ese nombre.'

const nameTaken = () => new HttpError(409, NAME_TAKEN, [{ path: 'name', message: NAME_TAKEN, code: 'custom' }])

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002'
}

const toCategoryDto = (category: CategoryRecord): CategoryDto => ({
  id: category.id,
  name: category.name,
  productCount: category._count.products,
})

export class CategoriesService {
  constructor(private readonly db: PrismaClient) {}

  private async storeOf(repo: CategoriesRepository, userId: string): Promise<string> {
    const storeId = await repo.storeIdOfUser(userId)
    if (!storeId) throw new HttpError(409, NO_STORE)
    return storeId
  }

  async list(actor: Actor): Promise<CategoryDto[]> {
    const repo = new CategoriesRepository(this.db)
    return (await repo.list(await this.storeOf(repo, actor.userId))).map(toCategoryDto)
  }

  async create(actor: Actor, body: CategoryBody): Promise<CategoryDto> {
    return this.guardUnique(() =>
      this.db.$transaction(async (tx) => {
        const repo = new CategoriesRepository(tx)
        const storeId = await this.storeOf(repo, actor.userId)
        if (await repo.nameTaken(storeId, body.name)) throw nameTaken()
        const created = await repo.create(storeId, body.name)
        await recordAudit(tx, {
          action: 'category.create',
          entity: 'categoria',
          entityId: String(created.id),
          actorId: actor.userId,
          storeId,
          newValue: { name: created.name },
          correlationId: actor.correlationId,
        })
        return toCategoryDto(created)
      }),
    )
  }

  async rename(actor: Actor, id: number, body: CategoryBody): Promise<CategoryDto> {
    return this.guardUnique(() =>
      this.db.$transaction(async (tx) => {
        const repo = new CategoriesRepository(tx)
        const storeId = await this.storeOf(repo, actor.userId)
        const before = await repo.findOwned(id, storeId)
        if (!before) throw new HttpError(404, NOT_FOUND)
        if (before.name === body.name) return toCategoryDto(before)
        if (await repo.nameTaken(storeId, body.name, id)) throw nameTaken()
        const renamed = await repo.rename(id, body.name)
        await recordAudit(tx, {
          action: 'category.update',
          entity: 'categoria',
          entityId: String(id),
          actorId: actor.userId,
          storeId,
          previousValue: { name: before.name },
          newValue: { name: renamed.name },
          correlationId: actor.correlationId,
        })
        return toCategoryDto(renamed)
      }),
    )
  }

  async remove(actor: Actor, id: number): Promise<void> {
    await this.db.$transaction(async (tx) => {
      const repo = new CategoriesRepository(tx)
      const storeId = await this.storeOf(repo, actor.userId)
      const category = await repo.findOwned(id, storeId)
      if (!category) throw new HttpError(404, NOT_FOUND)
      await repo.delete(id)
      await recordAudit(tx, {
        action: 'category.delete',
        entity: 'categoria',
        entityId: String(id),
        actorId: actor.userId,
        storeId,
        previousValue: { name: category.name, productCount: category._count.products },
        correlationId: actor.correlationId,
      })
    })
  }

  /** Dos altas simultáneas con el mismo nombre: la segunda choca con el índice único → 409. */
  private async guardUnique<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work()
    } catch (error) {
      if (isUniqueViolation(error)) throw nameTaken()
      throw error
    }
  }
}
