import { z } from 'zod'
import { normalizeWhatsapp } from '../stores/stores.schemas.js'

/** Contratos de `/api/v1/orders` (spec 3A-1). Los mismos esquemas generan el OpenAPI. */

/** RB-04; el CHECK `ventas_estado_chk` acepta los mismos. */
export const ORDER_STATUSES = ['nuevo', 'en_preparacion', 'despachado', 'entregado', 'cancelado'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

/** Canales de un pedido: la vitrina (`web`, 3B-1) y los manuales (decisión 3). */
export const ORDER_CHANNELS = ['web', 'whatsapp', 'tienda_fisica'] as const
export const MANUAL_CHANNELS = ['whatsapp', 'tienda_fisica'] as const
export type OrderChannel = (typeof ORDER_CHANNELS)[number]

export const ORDER_FILTERS = ['todos', ...ORDER_STATUSES] as const
export type OrderFilter = (typeof ORDER_FILTERS)[number]

/** Estados a los que se llega con `PATCH /orders/{id}/status` (nadie vuelve a `nuevo`). */
export const TARGET_STATUSES = ['en_preparacion', 'despachado', 'entregado', 'cancelado'] as const
export type TargetStatus = (typeof TARGET_STATUSES)[number]

export const MAX_ORDER_LINES = 30
export const MAX_LINE_QUANTITY = 1_000_000

const REASON_MAX = 160

export const ListOrdersQuerySchema = z.strictObject({
  estado: z.enum(ORDER_FILTERS, { error: 'Estado no válido.' }).default('todos'),
  buscar: z
    .string()
    .trim()
    .max(100, 'La búsqueda es demasiado larga.')
    .optional()
    .meta({ description: 'Código del pedido o nombre del cliente, sin mayúsculas ni tildes.' }),
  pagina: z.coerce
    .number({ error: 'La página debe ser un número.' })
    .int('La página debe ser un número entero.')
    .min(1, 'La página empieza en 1.')
    .max(10_000, 'La página es demasiado alta.')
    .default(1),
})
export type ListOrdersQuery = z.infer<typeof ListOrdersQuerySchema>

export const OrderParamSchema = z.strictObject({ id: z.uuid({ error: 'Pedido no válido.' }) })

/** Texto opcional: vacío o solo espacios se guarda como `null`. */
const optionalText = (max: number, message: string) =>
  z
    .string({ error: 'Debe ser texto.' })
    .trim()
    .max(max, message)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .default(null)

export const StatusBodySchema = z
  .strictObject({
    status: z.enum(TARGET_STATUSES, { error: 'Estado no válido.' }).meta({
      description: 'Aceptar = `en_preparacion`; Marcar despachado = `despachado` (descuenta el stock, D-21); Marcar entregado = `entregado`.',
    }),
    reason: optionalText(REASON_MAX, 'El motivo es demasiado largo (máximo 160 caracteres).').meta({
      description: 'Solo al cancelar (decisión 5): queda en la auditoría.',
      example: 'El cliente no lo retiró',
    }),
  })
  .superRefine((body, ctx) => {
    if (body.reason !== null && body.status !== 'cancelado') {
      ctx.addIssue({ code: 'custom', path: ['reason'], message: 'El motivo solo se indica al cancelar.' })
    }
  })
  .meta({ id: 'OrderStatusBody' })
export type StatusBody = z.infer<typeof StatusBodySchema>

const PhoneSchema = z
  .string({ error: 'El teléfono debe ser texto.' })
  .trim()
  .transform((value, ctx) => {
    if (value === '') return null
    const phone = normalizeWhatsapp(value)
    if (!phone) {
      ctx.addIssue({ code: 'custom', message: 'Ingresa un celular chileno de 9 dígitos que empiece con 9.' })
      return z.NEVER
    }
    return phone
  })
  .nullable()
  .default(null)
  .meta({ example: '9 8765 4321', description: 'Opcional; se guarda como +569XXXXXXXX.' })

export const CustomerEmailSchema = z
  .string({ error: 'El correo debe ser texto.' })
  .trim()
  .toLowerCase()
  .max(150, 'El correo es demasiado largo (máximo 150 caracteres).')
  .refine((value) => value === '' || z.email().safeParse(value).success, 'Ingresa un correo válido.')
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .default(null)

const LineSchema = z.strictObject({
  productId: z.uuid({ error: 'Producto no válido.' }),
  quantity: z
    .number({ error: 'Ingresa la cantidad como número entero.' })
    .int('Ingresa la cantidad como número entero.')
    .min(1, 'La cantidad debe ser al menos 1.')
    .max(MAX_LINE_QUANTITY, 'La cantidad no puede pasar de 1.000.000.'),
})

/** 1 a 30 líneas sin productos repetidos (pedido manual y pedido de la vitrina, spec 3B-1). */
export const OrderItemsSchema = z
  .array(LineSchema, { error: 'Agrega al menos un producto.' })
  .min(1, 'Agrega al menos un producto.')
  .max(MAX_ORDER_LINES, `Un pedido puede tener hasta ${MAX_ORDER_LINES} productos.`)
  .superRefine((lines, ctx) => {
    const seen = new Set<string>()
    lines.forEach((line, index) => {
      if (seen.has(line.productId)) {
        ctx.addIssue({ code: 'custom', path: [index, 'productId'], message: 'Este producto ya está en el pedido.' })
      }
      seen.add(line.productId)
    })
  })

export const CustomerNameSchema = z
  .string({ error: 'Ingresa el nombre del cliente.' })
  .trim()
  .min(2, 'Ingresa el nombre del cliente.')
  .max(140, 'El nombre es demasiado largo (máximo 140 caracteres).')
  .meta({ example: 'Juan Pérez' })

export const CreateOrderBodySchema = z
  .strictObject({
    customerName: CustomerNameSchema,
    customerPhone: PhoneSchema,
    customerEmail: CustomerEmailSchema,
    channel: z.enum(MANUAL_CHANNELS, { error: 'Indica si el pedido llegó por WhatsApp o en la tienda física.' }),
    items: OrderItemsSchema,
  })
  .meta({ id: 'CreateOrderBody', description: 'Pedido manual (decisión 3): parte como Nuevo con los precios del catálogo.' })
export type CreateOrderBody = z.infer<typeof CreateOrderBodySchema>

const LinePreviewSchema = z.object({ name: z.string(), quantity: z.number().int() })

export const OrderListItemSchema = z
  .object({
    id: z.uuid(),
    orderCode: z.string().meta({ example: '#0292' }),
    customerName: z.string(),
    channel: z.enum(ORDER_CHANNELS),
    totalClp: z.number().int(),
    status: z.enum(ORDER_STATUSES),
    createdAt: z.iso.datetime(),
    lines: z.array(LinePreviewSchema).meta({ description: 'De mayor a menor subtotal ("10 Hallulla + 5 Empanada de pino").' }),
  })
  .meta({ id: 'OrderListItem' })

export const OrderSummarySchema = z
  .object({
    total: z.number().int(),
    nuevo: z.number().int(),
    en_preparacion: z.number().int(),
    despachado: z.number().int(),
    entregado: z.number().int(),
    cancelado: z.number().int(),
    deliveredToday: z.number().int().meta({ description: 'Entregados hoy, en la hora de Chile (decisión 5).' }),
  })
  .meta({ id: 'OrderSummary', description: 'De toda la tienda, sin filtros.' })

export const OrderListSchema = z
  .object({
    items: z.array(OrderListItemSchema),
    summary: OrderSummarySchema,
    pagination: z.object({
      page: z.number().int(),
      pageSize: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  })
  .meta({ id: 'OrderList' })

export const OrderDetailSchema = z
  .object({
    id: z.uuid(),
    orderCode: z.string(),
    status: z.enum(ORDER_STATUSES),
    channel: z.enum(ORDER_CHANNELS),
    customer: z.object({
      name: z.string(),
      phone: z.string().nullable().meta({ example: '+56987654321' }),
      email: z.string().nullable(),
    }),
    subtotalClp: z.number().int(),
    totalClp: z.number().int(),
    createdAt: z.iso.datetime(),
    deliveredAt: z.iso.datetime().nullable(),
    lines: z.array(
      z.object({
        productId: z.uuid(),
        name: z.string(),
        quantity: z.number().int(),
        unitPriceClp: z.number().int(),
        subtotalClp: z.number().int(),
      }),
    ),
    transitions: z.array(z.enum(TARGET_STATUSES)).meta({ description: 'Estados a los que puede pasar ahora (RB-04).' }),
  })
  .meta({ id: 'OrderDetail' })

export const OrderResponseSchema = z.object({ order: OrderDetailSchema }).meta({ id: 'OrderResponse' })

export type OrderListDto = z.infer<typeof OrderListSchema>
export type OrderListItemDto = z.infer<typeof OrderListItemSchema>
export type OrderSummaryDto = z.infer<typeof OrderSummarySchema>
export type OrderDetailDto = z.infer<typeof OrderDetailSchema>
