import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { STORE_TIME_ZONE, calendarDateIn, startOfDay } from '../../shared/zoned-time.js'
import { InventoryRepository } from '../inventory/inventory.repository.js'
import { PAGE_SIZE } from '../products/products.schemas.js'
import { OrdersRepository, type OrderListRow } from './orders.repository.js'
import {
  AUDIT_ACTIONS,
  canTransition,
  dispatchReason,
  nextOrderCode,
  shortageMessage,
  transitionError,
  transitionsFrom,
} from './orders.rules.js'
import type {
  CreateOrderBody,
  ListOrdersQuery,
  OrderChannel,
  OrderDetailDto,
  OrderListDto,
  OrderListItemDto,
  OrderStatus,
  StatusBody,
} from './orders.schemas.js'

/** Pedidos (spec 3A-1): lista con indicadores, detalle, transiciones de RB-04 con stock (D-21) y pedido manual. */

const NO_STORE = 'Crea tu tienda antes de administrar tus pedidos.'
const NOT_FOUND = 'No encontramos ese pedido.'
const SHORTAGE = 'No hay stock suficiente para este pedido.'

interface FieldError {
  path: string
  message: string
  code: 'custom'
}

const fieldError = (path: string, message: string): FieldError => ({ path, message, code: 'custom' })

function toListItem(row: OrderListRow): OrderListItemDto {
  return {
    id: row.id,
    orderCode: row.orderCode,
    customerName: row.customerName,
    channel: row.channel as OrderChannel,
    totalClp: row.totalClp,
    status: row.status as OrderStatus,
    createdAt: row.createdAt.toISOString(),
    lines: row.lines,
  }
}

export interface OrdersServiceDeps {
  db: PrismaClient
  clock: Clock
}

export class OrdersService {
  constructor(private readonly deps: OrdersServiceDeps) {}

  private async storeOf(repo: OrdersRepository, userId: string): Promise<string> {
    const storeId = await repo.storeIdOfUser(userId)
    if (!storeId) throw new HttpError(409, NO_STORE)
    return storeId
  }

  async list(actor: Actor, query: ListOrdersQuery): Promise<OrderListDto> {
    const repo = new OrdersRepository(this.deps.db)
    const storeId = await this.storeOf(repo, actor.userId)
    const todayStart = startOfDay(calendarDateIn(this.deps.clock(), STORE_TIME_ZONE), STORE_TIME_ZONE)
    const [{ rows, total }, summary] = await Promise.all([
      repo.list(storeId, query.estado, query.buscar, query.pagina),
      repo.summary(storeId, todayStart),
    ])
    return {
      items: rows.map(toListItem),
      summary,
      pagination: { page: query.pagina, pageSize: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) },
    }
  }

  async detail(actor: Actor, id: string): Promise<OrderDetailDto> {
    const repo = new OrdersRepository(this.deps.db)
    return this.detailOf(repo, id, await this.storeOf(repo, actor.userId))
  }

  private async detailOf(repo: OrdersRepository, id: string, storeId: string): Promise<OrderDetailDto> {
    const order = await repo.findOwned(id, storeId)
    if (!order) throw new HttpError(404, NOT_FOUND)
    const status = order.status as OrderStatus
    return {
      id: order.id,
      orderCode: order.orderCode,
      status,
      channel: order.channel as OrderChannel,
      customer: { name: order.customerName, phone: order.customerPhone, email: order.customerEmail },
      subtotalClp: order.subtotalClp,
      totalClp: order.totalClp,
      createdAt: order.createdAt.toISOString(),
      deliveredAt: order.deliveredAt?.toISOString() ?? null,
      lines: await repo.lines(order.id),
      transitions: transitionsFrom(status),
    }
  }

  /** Aceptar, despachar (descuenta el stock, D-21), entregar o cancelar (RB-04). */
  async changeStatus(actor: Actor, id: string, body: StatusBody): Promise<OrderDetailDto> {
    const reader = new OrdersRepository(this.deps.db)
    const storeId = await this.storeOf(reader, actor.userId)
    await this.deps.db.$transaction(async (tx) => {
      const repo = new OrdersRepository(tx)
      const order = await repo.lock(id, storeId)
      if (!order) throw new HttpError(404, NOT_FOUND)
      if (!canTransition(order.status, body.status)) {
        throw new HttpError(409, transitionError(order.status, body.status))
      }

      if (body.status === 'despachado') await this.discountStock(tx, order.id, order.orderCode, storeId)
      await repo.setStatus(order.id, body.status, body.status === 'entregado' ? this.deps.clock() : null)
      await recordAudit(tx, {
        action: AUDIT_ACTIONS[body.status],
        entity: 'venta',
        entityId: order.id,
        actorId: actor.userId,
        storeId,
        previousValue: { status: order.status },
        newValue: { status: body.status },
        ...(body.reason !== null && { reason: body.reason }),
        correlationId: actor.correlationId,
      })
    })
    return this.detailOf(reader, id, storeId)
  }

  /**
   * D-21: al despachar se bloquea el inventario de cada producto (en orden de id, para que dos despachos no
   * se bloqueen entre sí), se vuelve a revisar el stock y se registra una salida por línea. Si algo no
   * alcanza, nada cambia y el pedido sigue en preparación.
   */
  private async discountStock(
    tx: Prisma.TransactionClient,
    orderId: string,
    orderCode: string,
    storeId: string,
  ): Promise<void> {
    const lines = [...(await new OrdersRepository(tx).lines(orderId))].sort((a, b) => a.productId.localeCompare(b.productId))
    const inventory = new InventoryRepository(tx)
    const locked = []
    const shortages: FieldError[] = []
    for (const line of lines) {
      const stock = await inventory.lock(line.productId, storeId)
      if (!stock) throw new HttpError(409, `${line.name} ya no está en tu catálogo.`)
      if (stock.currentStock < line.quantity) {
        shortages.push(fieldError('status', shortageMessage(line.name, stock.currentStock, line.quantity)))
      }
      locked.push({ line, stock })
    }
    if (shortages.length > 0) throw new HttpError(409, SHORTAGE, shortages)

    for (const { line, stock } of locked) {
      await inventory.changeStock(stock.id, stock.currentStock - line.quantity, {
        type: 'salida',
        quantity: line.quantity,
        reason: dispatchReason(orderCode),
      })
    }
  }

  /** "Nuevo pedido" (decisión 3): parte como Nuevo, con los precios del catálogo y el código siguiente. */
  async create(actor: Actor, body: CreateOrderBody): Promise<OrderDetailDto> {
    const reader = new OrdersRepository(this.deps.db)
    const storeId = await this.storeOf(reader, actor.userId)
    const products = new Map(
      (await reader.storeProducts(storeId, body.items.map((line) => line.productId))).map((product) => [product.id, product]),
    )

    const missing: FieldError[] = []
    const shortages: FieldError[] = []
    body.items.forEach((line, index) => {
      const product = products.get(line.productId)
      if (!product) {
        missing.push(fieldError(`items.${index}.productId`, 'Ese producto no está en tu catálogo.'))
      } else if (product.currentStock < line.quantity) {
        // D-21: control blando al crear; no reserva stock.
        shortages.push(fieldError(`items.${index}.quantity`, shortageMessage(product.name, product.currentStock, line.quantity)))
      }
    })
    if (missing.length > 0) throw new HttpError(422, 'Revisa los productos del pedido.', missing)
    if (shortages.length > 0) throw new HttpError(409, SHORTAGE, shortages)

    const lines = body.items.map((line) => ({
      productId: line.productId,
      quantity: line.quantity,
      unitPriceClp: products.get(line.productId)?.priceClp ?? 0,
    }))
    const totalClp = lines.reduce((sum, line) => sum + line.quantity * line.unitPriceClp, 0)

    const id = await this.deps.db.$transaction(async (tx) => {
      const repo = new OrdersRepository(tx)
      const orderCode = nextOrderCode(await repo.lockLastCodeNumber(storeId))
      const orderId = await repo.create({
        storeId,
        orderCode,
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        customerEmail: body.customerEmail,
        channel: body.channel,
        totalClp,
        createdAt: this.deps.clock(),
        lines,
      })
      await recordAudit(tx, {
        action: 'order.create',
        entity: 'venta',
        entityId: orderId,
        actorId: actor.userId,
        storeId,
        // Sin teléfono ni correo del cliente en la auditoría (datos personales).
        newValue: { orderCode, status: 'nuevo', channel: body.channel, totalClp, lines: lines.length },
        correlationId: actor.correlationId,
      })
      return orderId
    })
    return this.detailOf(reader, id, storeId)
  }
}
