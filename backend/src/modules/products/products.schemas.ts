import { z } from 'zod'

/** Contratos de `/api/v1/products` (spec 1B-1, decisión 5: alta mínima; 2A-1 la amplía). */

const MAX_PRICE_CLP = 99_999_999
const MAX_STOCK = 1_000_000

const wholeNumber = (field: string, max: number) =>
  z
    .number({ error: `Ingresa ${field} como número entero.` })
    .int(`Ingresa ${field} como número entero.`)
    .min(0, `${field[0]?.toUpperCase()}${field.slice(1)} no puede ser negativo.`)
    .max(max, `${field[0]?.toUpperCase()}${field.slice(1)} es demasiado alto.`)

export const CreateProductBodySchema = z
  .strictObject({
    name: z
      .string({ error: 'Ingresa el nombre del producto.' })
      .trim()
      .min(2, 'Ingresa el nombre del producto.')
      .max(160, 'El nombre es demasiado largo (máximo 160 caracteres).'),
    priceClp: wholeNumber('el precio', MAX_PRICE_CLP).meta({ description: 'Pesos chilenos, sin decimales (RB-07).', example: 1500 }),
    stock: wholeNumber('el stock', MAX_STOCK).meta({ description: 'Stock inicial.', example: 20 }),
    minimumStock: wholeNumber('el stock mínimo', MAX_STOCK).default(0),
    categoryId: z.number({ error: 'Categoría no válida.' }).int('Categoría no válida.').positive('Categoría no válida.').nullable().default(null),
    published: z.boolean({ error: 'Debe ser verdadero o falso.' }).default(false),
  })
  .meta({ id: 'CreateProductBody' })

export const ProductSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    priceClp: z.number().int(),
    categoryId: z.number().int().nullable(),
    published: z.boolean(),
    stock: z.object({ current: z.number().int(), minimum: z.number().int() }),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Product' })

export const ProductResponseSchema = z.object({ product: ProductSchema }).meta({ id: 'ProductResponse' })

export type CreateProductBody = z.infer<typeof CreateProductBodySchema>
export type ProductDto = z.infer<typeof ProductSchema>
