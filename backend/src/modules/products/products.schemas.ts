import { z } from 'zod'

/** Contratos de `/api/v1/products` (spec 1B-1 alta mínima; spec 2A-1 catálogo completo). */

const MAX_PRICE_CLP = 99_999_999
const MAX_STOCK = 1_000_000
export const PAGE_SIZE = 20
/** Máximo de un `integer` de PostgreSQL (ids de categoría). */
const MAX_INT = 2_147_483_647

const wholeNumber = (field: string, max: number) =>
  z
    .number({ error: `Ingresa ${field} como número entero.` })
    .int(`Ingresa ${field} como número entero.`)
    .min(0, `${field[0]?.toUpperCase()}${field.slice(1)} no puede ser negativo.`)
    .max(max, `${field[0]?.toUpperCase()}${field.slice(1)} es demasiado alto.`)

const NameSchema = z
  .string({ error: 'Ingresa el nombre del producto.' })
  .trim()
  .min(2, 'Ingresa el nombre del producto.')
  .max(160, 'El nombre es demasiado largo (máximo 160 caracteres).')

const PriceSchema = wholeNumber('el precio', MAX_PRICE_CLP).meta({ description: 'Pesos chilenos, sin decimales (RB-07).', example: 1500 })

/** Texto opcional: vacío o solo espacios se guarda como `null`. */
const optionalText = (max: number, message: string) =>
  z
    .string({ error: 'Debe ser texto.' })
    .trim()
    .max(max, message)
    .transform((value) => (value === '' ? null : value))
    .nullable()

const DescriptionSchema = optionalText(2000, 'La descripción es demasiado larga (máximo 2.000 caracteres).')
const SkuSchema = optionalText(60, 'El SKU es demasiado largo (máximo 60 caracteres).').meta({
  description: 'Código interno, único en la tienda.',
  example: 'PAN-001',
})
const CategoryIdSchema = z
  .number({ error: 'Categoría no válida.' })
  .int('Categoría no válida.')
  .positive('Categoría no válida.')
  .max(MAX_INT, 'Categoría no válida.')
  .nullable()
const ImageUrlSchema = z
  .string({ error: 'Foto no válida.' })
  .max(500, 'Foto no válida.')
  .nullable()
  .meta({ description: 'URL de Cloudinary devuelta al subir con la firma de `/uploads/signature`.' })
const PublishedSchema = z.boolean({ error: 'Debe ser verdadero o falso.' })

export const CreateProductBodySchema = z
  .strictObject({
    name: NameSchema,
    description: DescriptionSchema.default(null),
    priceClp: PriceSchema,
    sku: SkuSchema.default(null),
    stock: wholeNumber('el stock', MAX_STOCK).meta({ description: 'Stock inicial.', example: 20 }),
    minimumStock: wholeNumber('el stock mínimo', MAX_STOCK).default(0),
    categoryId: CategoryIdSchema.default(null),
    imageUrl: ImageUrlSchema.default(null),
    published: PublishedSchema.default(false),
  })
  .meta({ id: 'CreateProductBody' })

export const UpdateProductBodySchema = z
  .strictObject({
    name: NameSchema.optional(),
    description: DescriptionSchema.optional(),
    priceClp: PriceSchema.optional(),
    sku: SkuSchema.optional(),
    categoryId: CategoryIdSchema.optional(),
    imageUrl: ImageUrlSchema.optional().meta({ description: '`null` quita la foto (y la borra de Cloudinary).' }),
    published: PublishedSchema.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, { message: 'Indica al menos un campo para modificar.' })
  .meta({ id: 'UpdateProductBody', description: 'Edición parcial. El stock y el mínimo se editan en inventario (2B-1).' })

export const ProductIdParamSchema = z.strictObject({
  id: z.uuid({ error: 'Producto no válido.' }),
})

export const PRODUCT_FILTERS = ['todos', 'disponible', 'stock_bajo', 'agotado', 'mas_vendidos'] as const
export type ProductFilter = (typeof PRODUCT_FILTERS)[number]

export const ListProductsQuerySchema = z.strictObject({
  pagina: z.coerce
    .number({ error: 'La página debe ser un número.' })
    .int('La página debe ser un número entero.')
    .min(1, 'La página empieza en 1.')
    .max(10_000, 'La página es demasiado alta.')
    .default(1),
  buscar: z.string().trim().max(100, 'La búsqueda es demasiado larga.').optional(),
  filtro: z.enum(PRODUCT_FILTERS, { error: 'Filtro no válido.' }).default('todos'),
  categoria: z
    .union([z.literal('sin'), z.coerce.number().int().positive().max(MAX_INT)], { error: 'Categoría no válida.' })
    .optional()
    .meta({ description: 'Id de la categoría, o `sin` para los productos sin categoría.' }),
})
export type ListProductsQuery = z.infer<typeof ListProductsQuerySchema>

export const STOCK_STATUSES = ['disponible', 'stock_bajo', 'agotado'] as const
export type StockStatus = (typeof STOCK_STATUSES)[number]

const StockSchema = z.object({
  current: z.number().int(),
  minimum: z.number().int(),
  status: z.enum(STOCK_STATUSES).meta({ description: 'RB-03: agotado si es 0; stock bajo si es menor o igual al mínimo.' }),
})

const ProductFields = {
  id: z.uuid(),
  name: z.string(),
  sku: z.string().nullable(),
  priceClp: z.number().int(),
  imageUrl: z.string().nullable(),
  published: z.boolean(),
  category: z.object({ id: z.number().int(), name: z.string() }).nullable(),
  stock: StockSchema,
  soldLast30Days: z.number().int().meta({ description: 'Unidades de pedidos no cancelados de los últimos 30 días.' }),
}

export const ProductListItemSchema = z.object(ProductFields).meta({ id: 'ProductListItem' })

export const ProductSchema = z
  .object({
    ...ProductFields,
    /** Compatibilidad con 1B-2: el id de la categoría además del objeto. */
    categoryId: z.number().int().nullable(),
    description: z.string().nullable(),
    hasSales: z.boolean().meta({ description: 'Con ventas no se puede eliminar: se oculta (decisión 3).' }),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'Product' })

export const ProductResponseSchema = z.object({ product: ProductSchema }).meta({ id: 'ProductResponse' })

export const ProductListSchema = z
  .object({
    items: z.array(ProductListItemSchema),
    pagination: z.object({
      page: z.number().int(),
      pageSize: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
    usage: z.object({
      used: z.number().int(),
      limit: z.number().int().nullable().meta({ description: '`null` = sin límite.' }),
      planName: z.string(),
    }),
  })
  .meta({ id: 'ProductList' })

export type CreateProductBody = z.infer<typeof CreateProductBodySchema>
export type UpdateProductBody = z.infer<typeof UpdateProductBodySchema>
export type ProductDto = z.infer<typeof ProductSchema>
export type ProductListItemDto = z.infer<typeof ProductListItemSchema>
export type ProductListDto = z.infer<typeof ProductListSchema>

/** RB-03 (.cursorrules): agotado cuando es 0; stock bajo cuando es menor o igual al mínimo. */
export function stockStatus(current: number, minimum: number): StockStatus {
  if (current === 0) return 'agotado'
  if (current <= minimum) return 'stock_bajo'
  return 'disponible'
}
