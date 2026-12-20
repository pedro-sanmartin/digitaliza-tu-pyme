import type { PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { STORE_TIME_ZONE, calendarDateIn } from '../../shared/zoned-time.js'
import { PAGE_SIZE, stockStatus, type StockStatus } from '../products/products.schemas.js'
import { toCsv } from '../../shared/csv.js'
import { InventoryRepository, type InventoryRow, type LockedInventory } from './inventory.repository.js'
import {
  MAX_STOCK,
  type AdjustBody,
  type ExportInventoryQuery,
  type InventoryAlertsDto,
  type InventoryItemDto,
  type InventoryListDto,
  type InventoryMovementsDto,
  type ListInventoryQuery,
  type MinimumBody,
  type MovementType,
  type RestockBody,
} from './inventory.schemas.js'

/** Inventario (spec 2B-1): stock con alertas, reponer, corregir, mínimo, movimientos y CSV. */

const NO_STORE = 'Crea tu tienda antes de administrar el inventario.'
const NOT_FOUND = 'No encontramos ese producto.'

const STATUS_LABELS: Record<StockStatus, string> = {
  disponible: 'Disponible',
  stock_bajo: 'Stock bajo',
  agotado: 'Agotado',
}

const CSV_HEADER = ['Producto', 'SKU', 'Stock actual', 'Stock mínimo', 'Estado', 'Visible en la vitrina']

function toItem(row: InventoryRow): InventoryItemDto {
  return {
    productId: row.productId,
    name: row.name,
    sku: row.sku,
    imageUrl: row.imageUrl,
    published: row.published,
    stock: {
      current: row.currentStock,
      minimum: row.minimumStock,
      status: stockStatus(row.currentStock, row.minimumStock),
    },
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** Cantidad con signo para el historial: una salida resta. */
const signed = (type: string, quantity: number): number => (type === 'salida' ? -quantity : quantity)

const fieldError = (status: number, path: string, message: string) =>
  new HttpError(status, message, [{ path, message, code: 'custom' }])

export interface InventoryServiceDeps {
  db: PrismaClient
  clock: Clock
}

interface StockChange {
  stock: number
  movement: { type: MovementType; quantity: number; reason: string | null }
  action: 'inventory.restock' | 'inventory.adjust'
}

export class InventoryService {
  constructor(private readonly deps: InventoryServiceDeps) {}

  private async storeOf(repo: InventoryRepository, userId: string): Promise<string> {
    const storeId = await repo.storeIdOfUser(userId)
    if (!storeId) throw new HttpError(409, NO_STORE)
    return storeId
  }

  async list(actor: Actor, query: ListInventoryQuery): Promise<InventoryListDto> {
    const repo = new InventoryRepository(this.deps.db)
    const storeId = await this.storeOf(repo, actor.userId)
    const [{ rows, total }, summary] = await Promise.all([
      repo.list(storeId, query.estado, query.buscar, query.pagina),
      repo.summary(storeId),
    ])
    return {
      items: rows.map(toItem),
      summary,
      pagination: { page: query.pagina, pageSize: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) },
    }
  }

  async alerts(actor: Actor): Promise<InventoryAlertsDto> {
    const repo = new InventoryRepository(this.deps.db)
    const { lowStock, outOfStock } = await repo.summary(await this.storeOf(repo, actor.userId))
    return { lowStock, outOfStock, total: lowStock + outOfStock }
  }

  /** "Reponer": suma unidades con un movimiento de entrada (decisión 2). */
  restock(actor: Actor, productId: string, body: RestockBody): Promise<InventoryItemDto> {
    return this.changeStock(actor, productId, (inventory) => {
      const stock = inventory.currentStock + body.quantity
      if (stock > MAX_STOCK) {
        throw fieldError(
          422,
          'quantity',
          `Con esta cantidad pasarías de 1.000.000 unidades (tienes ${inventory.currentStock.toLocaleString('es-CL')}).`,
        )
      }
      return {
        stock,
        movement: { type: 'entrada', quantity: body.quantity, reason: body.reason },
        action: 'inventory.restock',
      }
    })
  }

  /** "Corregir stock": fija el valor real con un ajuste por la diferencia y motivo obligatorio (decisión 2). */
  adjust(actor: Actor, productId: string, body: AdjustBody): Promise<InventoryItemDto> {
    return this.changeStock(actor, productId, (inventory) => {
      const difference = body.stock - inventory.currentStock
      if (difference === 0) {
        const units = inventory.currentStock === 1 ? 'unidad registrada' : 'unidades registradas'
        throw fieldError(422, 'stock', `Ya tienes ${inventory.currentStock.toLocaleString('es-CL')} ${units}.`)
      }
      return {
        stock: body.stock,
        movement: { type: 'ajuste', quantity: difference, reason: body.reason },
        action: 'inventory.adjust',
      }
    })
  }

  private async changeStock(
    actor: Actor,
    productId: string,
    plan: (inventory: LockedInventory) => StockChange,
  ): Promise<InventoryItemDto> {
    const reader = new InventoryRepository(this.deps.db)
    const storeId = await this.storeOf(reader, actor.userId)
    await this.deps.db.$transaction(async (tx) => {
      const repo = new InventoryRepository(tx)
      const inventory = await repo.lock(productId, storeId)
      if (!inventory) throw new HttpError(404, NOT_FOUND)

      const change = plan(inventory)
      await repo.changeStock(inventory.id, change.stock, change.movement)
      await recordAudit(tx, {
        action: change.action,
        entity: 'inventario',
        entityId: inventory.id,
        actorId: actor.userId,
        storeId,
        previousValue: { productId, stock: inventory.currentStock },
        newValue: { productId, stock: change.stock, quantity: change.movement.quantity },
        ...(change.movement.reason !== null && { reason: change.movement.reason }),
        correlationId: actor.correlationId,
      })
    })
    return this.itemOf(reader, productId, storeId)
  }

  /** Cambia el stock mínimo ("Configurar alertas", decisión 4). Sin movimiento, pero auditado. */
  async setMinimum(actor: Actor, productId: string, body: MinimumBody): Promise<InventoryItemDto> {
    const reader = new InventoryRepository(this.deps.db)
    const storeId = await this.storeOf(reader, actor.userId)
    await this.deps.db.$transaction(async (tx) => {
      const repo = new InventoryRepository(tx)
      const inventory = await repo.lock(productId, storeId)
      if (!inventory) throw new HttpError(404, NOT_FOUND)
      if (inventory.minimumStock === body.minimumStock) return

      await repo.setMinimum(inventory.id, body.minimumStock)
      await recordAudit(tx, {
        action: 'inventory.minimum',
        entity: 'inventario',
        entityId: inventory.id,
        actorId: actor.userId,
        storeId,
        previousValue: { productId, minimumStock: inventory.minimumStock },
        newValue: { productId, minimumStock: body.minimumStock },
        correlationId: actor.correlationId,
      })
    })
    return this.itemOf(reader, productId, storeId)
  }

  /** Historial del producto: los últimos 20 movimientos (decisión 3). */
  async movements(actor: Actor, productId: string): Promise<InventoryMovementsDto> {
    const repo = new InventoryRepository(this.deps.db)
    const storeId = await this.storeOf(repo, actor.userId)
    const item = await this.itemOf(repo, productId, storeId)
    const rows = await repo.movements(productId)
    return {
      item,
      movements: rows.map((row) => ({
        id: row.id,
        type: row.type as MovementType,
        quantity: signed(row.type, row.quantity),
        reason: row.reason,
        createdAt: row.createdAt.toISOString(),
      })),
    }
  }

  /** CSV del filtro actual, sin paginar (decisión 5), con nombre `inventario-AAAA-MM-DD.csv` en hora de Chile. */
  async export(actor: Actor, query: ExportInventoryQuery): Promise<{ filename: string; csv: string }> {
    const repo = new InventoryRepository(this.deps.db)
    const storeId = await this.storeOf(repo, actor.userId)
    const rows = await repo.exportRows(storeId, query.estado, query.buscar)
    const csv = toCsv([
      CSV_HEADER,
      ...rows.map((row) => [
        row.name,
        row.sku ?? '',
        row.currentStock,
        row.minimumStock,
        STATUS_LABELS[stockStatus(row.currentStock, row.minimumStock)],
        row.published ? 'Sí' : 'No',
      ]),
    ])
    // Exportación de datos (.cursorrules §8, spec 3C-2 decisión 5): el filtro y el número de filas.
    await recordAudit(this.deps.db, {
      action: 'inventory.export',
      entity: 'tienda',
      entityId: storeId,
      actorId: actor.userId,
      storeId,
      newValue: { estado: query.estado, buscar: query.buscar ?? null, rows: rows.length },
      correlationId: actor.correlationId,
    })
    const { year, month, day } = calendarDateIn(this.deps.clock(), STORE_TIME_ZONE)
    const pad = (value: number) => String(value).padStart(2, '0')
    return { filename: `inventario-${year}-${pad(month)}-${pad(day)}.csv`, csv }
  }

  private async itemOf(repo: InventoryRepository, productId: string, storeId: string): Promise<InventoryItemDto> {
    const row = await repo.item(productId, storeId)
    if (!row) throw new HttpError(404, NOT_FOUND)
    return toItem(row)
  }
}
