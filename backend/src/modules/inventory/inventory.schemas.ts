import { z } from 'zod'
import { STOCK_STATUSES } from '../products/products.schemas.js'

/** Contratos de `/api/v1/inventory` (spec 2B-1). */

export const MAX_STOCK = 1_000_000
export const MOVEMENTS_LIMIT = 20

const units = (field: string, min: number) =>
  z
    .number({ error: `Ingresa ${field} como número entero.` })
    .int(`Ingresa ${field} como número entero.`)
    .min(min, min === 0 ? `${capitalize(field)} no puede ser negativo.` : `${capitalize(field)} debe ser al menos ${min}.`)
    .max(MAX_STOCK, `${capitalize(field)} no puede pasar de 1.000.000.`)

function capitalize(text: string): string {
  return `${text[0]?.toUpperCase() ?? ''}${text.slice(1)}`
}

export const INVENTORY_FILTERS = ['todos', 'disponible', 'stock_bajo', 'agotado'] as const
export type InventoryFilter = (typeof INVENTORY_FILTERS)[number]

const filterFields = {
  estado: z.enum(INVENTORY_FILTERS, { error: 'Estado no válido.' }).default('todos'),
  buscar: z.string().trim().max(100, 'La búsqueda es demasiado larga.').optional(),
}

export const ListInventoryQuerySchema = z.strictObject({
  ...filterFields,
  pagina: z.coerce
    .number({ error: 'La página debe ser un número.' })
    .int('La página debe ser un número entero.')
    .min(1, 'La página empieza en 1.')
    .max(10_000, 'La página es demasiado alta.')
    .default(1),
})
export type ListInventoryQuery = z.infer<typeof ListInventoryQuerySchema>

export const ExportInventoryQuerySchema = z.strictObject(filterFields)
export type ExportInventoryQuery = z.infer<typeof ExportInventoryQuerySchema>

export const InventoryProductParamSchema = z.strictObject({
  productId: z.uuid({ error: 'Producto no válido.' }),
})

export const RestockBodySchema = z
  .strictObject({
    quantity: units('la cantidad', 1).meta({ description: 'Unidades que llegan.', example: 12 }),
    reason: z
      .string({ error: 'El motivo debe ser texto.' })
      .trim()
      .max(160, 'El motivo es demasiado largo (máximo 160 caracteres).')
      .transform((value) => (value === '' ? null : value))
      .nullable()
      .default(null)
      .meta({ description: 'Opcional, p. ej. "Compra al proveedor".' }),
  })
  .meta({ id: 'RestockBody', description: 'Reponer: suma unidades y registra un movimiento de entrada.' })

export const AdjustBodySchema = z
  .strictObject({
    stock: units('el stock', 0).meta({ description: 'Unidades reales después del conteo.', example: 8 }),
    reason: z
      .string({ error: 'Indica el motivo de la corrección.' })
      .trim()
      .min(3, 'Indica el motivo de la corrección (al menos 3 caracteres).')
      .max(160, 'El motivo es demasiado largo (máximo 160 caracteres).')
      .meta({ example: 'Conteo' }),
  })
  .meta({ id: 'AdjustBody', description: 'Corregir stock: fija el valor real y registra un ajuste con la diferencia.' })

export const MinimumBodySchema = z
  .strictObject({
    minimumStock: units('el stock mínimo', 0).meta({ description: 'Bajo o igual a este valor se avisa (RB-03).', example: 5 }),
  })
  .meta({ id: 'MinimumStockBody' })

export type RestockBody = z.infer<typeof RestockBodySchema>
export type AdjustBody = z.infer<typeof AdjustBodySchema>
export type MinimumBody = z.infer<typeof MinimumBodySchema>

const StockSchema = z.object({
  current: z.number().int(),
  minimum: z.number().int(),
  status: z.enum(STOCK_STATUSES).meta({ description: 'RB-03: agotado si es 0; stock bajo si es menor o igual al mínimo.' }),
})

export const InventoryItemSchema = z
  .object({
    productId: z.uuid(),
    name: z.string(),
    sku: z.string().nullable(),
    imageUrl: z.string().nullable(),
    published: z.boolean(),
    stock: StockSchema,
    updatedAt: z.iso.datetime().meta({ description: 'Último cambio del stock o del mínimo.' }),
  })
  .meta({ id: 'InventoryItem' })

export const InventorySummarySchema = z
  .object({
    total: z.number().int(),
    inStock: z.number().int().meta({ description: 'Productos con al menos 1 unidad (decisión 6).' }),
    normal: z.number().int().meta({ description: 'Stock sobre el mínimo.' }),
    lowStock: z.number().int(),
    outOfStock: z.number().int(),
  })
  .meta({ id: 'InventorySummary', description: 'De toda la tienda, sin filtros.' })

export const InventoryListSchema = z
  .object({
    items: z.array(InventoryItemSchema),
    summary: InventorySummarySchema,
    pagination: z.object({
      page: z.number().int(),
      pageSize: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  })
  .meta({ id: 'InventoryList' })

export const InventoryAlertsSchema = z
  .object({
    lowStock: z.number().int(),
    outOfStock: z.number().int(),
    total: z.number().int(),
  })
  .meta({ id: 'InventoryAlerts', description: 'Para la campana del encabezado (D-17).' })

export const InventoryItemResponseSchema = z.object({ item: InventoryItemSchema }).meta({ id: 'InventoryItemResponse' })

export const MOVEMENT_TYPES = ['entrada', 'salida', 'ajuste'] as const
export type MovementType = (typeof MOVEMENT_TYPES)[number]

export const InventoryMovementSchema = z
  .object({
    id: z.uuid(),
    type: z.enum(MOVEMENT_TYPES),
    quantity: z.number().int().meta({ description: 'Con signo: positivo suma, negativo resta.' }),
    reason: z.string().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'InventoryMovement' })

export const InventoryMovementsSchema = z
  .object({
    item: InventoryItemSchema,
    movements: z.array(InventoryMovementSchema).meta({ description: `Los últimos ${MOVEMENTS_LIMIT}, del más nuevo al más antiguo.` }),
  })
  .meta({ id: 'InventoryMovements' })

export type InventoryItemDto = z.infer<typeof InventoryItemSchema>
export type InventorySummaryDto = z.infer<typeof InventorySummarySchema>
export type InventoryListDto = z.infer<typeof InventoryListSchema>
export type InventoryAlertsDto = z.infer<typeof InventoryAlertsSchema>
export type InventoryMovementDto = z.infer<typeof InventoryMovementSchema>
export type InventoryMovementsDto = z.infer<typeof InventoryMovementsSchema>
