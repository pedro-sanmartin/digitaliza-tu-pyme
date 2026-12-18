import { z } from 'zod'

/** Contrato de `GET /api/v1/dashboard` (spec 2C-1). Solo lectura. */

export const ORDER_STATUSES = ['nuevo', 'en_preparacion', 'despachado', 'entregado', 'cancelado'] as const

const OrderSummarySchema = z
  .object({
    id: z.uuid(),
    orderCode: z.string(),
    customerName: z.string(),
    totalClp: z.number().int(),
    status: z.enum(ORDER_STATUSES),
    createdAt: z.iso.datetime(),
    itemCount: z.number().int().meta({ description: 'Productos distintos del pedido.' }),
    firstItem: z
      .object({ name: z.string(), quantity: z.number().int() })
      .nullable()
      .meta({ description: 'El producto de mayor subtotal, para el resumen ("2 Marraqueta").' }),
  })
  .meta({ id: 'DashboardOrder' })

export const DashboardSchema = z
  .object({
    sales: z.object({
      todayClp: z.number().int().meta({ description: 'Pedidos no cancelados de hoy (hora de Chile).' }),
      comparisonClp: z.number().int().meta({ description: 'Ayer, desde la medianoche hasta la misma hora (decisión 2).' }),
      changePercent: z.number().int().nullable().meta({ description: '`null` si ayer a esta hora no hubo ventas.' }),
    }),
    pendingOrders: z.number().int().meta({ description: 'Nuevos + en preparación (decisión 3).' }),
    products: z.object({
      used: z.number().int(),
      limit: z.number().int().nullable().meta({ description: '`null` = sin límite.' }),
      planName: z.string(),
    }),
    stockAlerts: z.object({ lowStock: z.number().int(), outOfStock: z.number().int(), total: z.number().int() }),
    week: z
      .array(z.object({ date: z.iso.date(), totalClp: z.number().int(), orders: z.number().int() }))
      .meta({ description: 'Últimos 7 días con hoy incluido, del más antiguo al más nuevo (decisión 4).' }),
    recentOrders: z.array(OrderSummarySchema).meta({ description: 'Los 5 pedidos más nuevos, de cualquier estado.' }),
  })
  .meta({ id: 'Dashboard' })

export type DashboardDto = z.infer<typeof DashboardSchema>
export type DashboardOrderDto = z.infer<typeof OrderSummarySchema>
