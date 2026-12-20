import type { PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { OrdersRepository } from './orders.repository.js'
import { nextOrderCode, shortageMessage } from './orders.rules.js'
import type { OrderChannel } from './orders.schemas.js'

/**
 * Crea un pedido `nuevo` (spec 3A-1 decisión 3, spec 3B-1 alcance 6). La usan el pedido manual y el de
 * la vitrina: valida los productos y el stock, copia los precios del catálogo (RB-07), toma el código
 * correlativo con la tienda bloqueada (3A-1 decisión 4) y audita sin los datos de contacto del cliente.
 */

export interface PlaceOrderInput {
  storeId: string
  /** `null` = cliente anónimo de la vitrina (D-09). */
  actorId: string | null
  correlationId: string
  customerName: string
  customerPhone: string | null
  customerEmail: string | null
  channel: OrderChannel
  items: { productId: string; quantity: number }[]
  /** La vitrina solo acepta productos publicados; el pedido manual, cualquiera de la tienda. */
  onlyPublished: boolean
  /** Mensaje de la línea cuyo producto no se puede pedir (422). */
  unavailableMessage: string
}

export interface PlacedOrder {
  id: string
  orderCode: string
  createdAt: Date
  totalClp: number
}

const SHORTAGE = 'No hay stock suficiente para este pedido.'

const fieldError = (path: string, message: string) => ({ path, message, code: 'custom' as const })

export async function placeOrder(db: PrismaClient, clock: Clock, input: PlaceOrderInput): Promise<PlacedOrder> {
  const reader = new OrdersRepository(db)
  const products = new Map(
    (await reader.storeProducts(input.storeId, input.items.map((line) => line.productId)))
      .filter((product) => !input.onlyPublished || product.published)
      .map((product) => [product.id, product]),
  )

  const missing: ReturnType<typeof fieldError>[] = []
  const shortages: ReturnType<typeof fieldError>[] = []
  input.items.forEach((line, index) => {
    const product = products.get(line.productId)
    if (!product) {
      missing.push(fieldError(`items.${index}.productId`, input.unavailableMessage))
    } else if (product.currentStock < line.quantity) {
      // D-21: control blando al crear; no reserva stock.
      shortages.push(fieldError(`items.${index}.quantity`, shortageMessage(product.name, product.currentStock, line.quantity)))
    }
  })
  if (missing.length > 0) throw new HttpError(422, 'Revisa los productos del pedido.', missing)
  if (shortages.length > 0) throw new HttpError(409, SHORTAGE, shortages)

  const lines = input.items.map((line) => ({
    productId: line.productId,
    quantity: line.quantity,
    unitPriceClp: products.get(line.productId)?.priceClp ?? 0,
  }))
  const totalClp = lines.reduce((sum, line) => sum + line.quantity * line.unitPriceClp, 0)
  const createdAt = clock()

  return db.$transaction(async (tx) => {
    const repo = new OrdersRepository(tx)
    const orderCode = nextOrderCode(await repo.lockLastCodeNumber(input.storeId))
    const id = await repo.create({
      storeId: input.storeId,
      orderCode,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail,
      channel: input.channel,
      totalClp,
      createdAt,
      lines,
    })
    await recordAudit(tx, {
      action: 'order.create',
      entity: 'venta',
      entityId: id,
      actorId: input.actorId,
      storeId: input.storeId,
      // Sin nombre, teléfono ni correo del cliente en la auditoría (datos personales).
      newValue: { orderCode, status: 'nuevo', channel: input.channel, totalClp, lines: lines.length },
      correlationId: input.correlationId,
    })
    return { id, orderCode, createdAt, totalClp }
  })
}
