import { z } from 'zod'

/** Contratos de `/api/v1/categories` (spec 2A-1, alcance 6; decisión 6). */

const CategoryNameSchema = z
  .string({ error: 'Ingresa el nombre de la categoría.' })
  .trim()
  .min(2, 'El nombre debe tener al menos 2 caracteres.')
  .max(100, 'El nombre es demasiado largo (máximo 100 caracteres).')

export const CategoryBodySchema = z.strictObject({ name: CategoryNameSchema }).meta({ id: 'CategoryBody' })

export const CategoryIdParamSchema = z.strictObject({
  id: z.coerce.number({ error: 'Categoría no válida.' }).int('Categoría no válida.').positive('Categoría no válida.').max(2_147_483_647, 'Categoría no válida.'),
})

export const CategorySchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    productCount: z.number().int().meta({ description: 'Productos de la tienda en esta categoría.' }),
  })
  .meta({ id: 'Category' })

export const CategoryResponseSchema = z.object({ category: CategorySchema }).meta({ id: 'CategoryResponse' })
export const CategoryListSchema = z.object({ items: z.array(CategorySchema) }).meta({ id: 'CategoryList' })

export type CategoryBody = z.infer<typeof CategoryBodySchema>
export type CategoryDto = z.infer<typeof CategorySchema>
