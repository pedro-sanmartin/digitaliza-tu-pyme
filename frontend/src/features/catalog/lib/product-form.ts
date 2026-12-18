import { parseWholeNumber } from '@/shared/lib/numbers'
import type { Product, ProductInput } from '../api/catalog.api'

/** Validación en el cliente del formulario del producto (spec 2A-2, alcance 4). La API valida lo mismo (2A-1). */

export type Errors<F extends string> = Partial<Record<F, string>>

const NAME_MAX = 160
const DESCRIPTION_MAX = 2000
const SKU_MAX = 60
const MAX_PRICE_CLP = 99_999_999
const MAX_STOCK = 1_000_000

export interface ProductFormValues {
  name: string
  description: string
  price: string
  sku: string
  /** Id de la categoría como texto, o vacío. */
  categoryId: string
  published: boolean
  /** Solo al crear. */
  stock: string
  minimumStock: string
}

export type ProductField = 'name' | 'description' | 'price' | 'sku' | 'categoryId' | 'stock' | 'minimumStock' | 'image'

export const emptyProductForm = (): ProductFormValues => ({
  name: '',
  description: '',
  price: '',
  sku: '',
  categoryId: '',
  published: true,
  stock: '',
  minimumStock: '0',
})

export const formFromProduct = (product: Product): ProductFormValues => ({
  name: product.name,
  description: product.description ?? '',
  price: String(product.priceClp),
  sku: product.sku ?? '',
  categoryId: product.categoryId === null ? '' : String(product.categoryId),
  published: product.published,
  stock: String(product.stock.current),
  minimumStock: String(product.stock.minimum),
})

export interface ParsedProduct {
  fields: Omit<ProductInput, 'imageUrl'>
  stock: number
  minimumStock: number
}

function wholeNumber(
  raw: string,
  errors: Errors<ProductField>,
  field: 'stock' | 'minimumStock',
  empty: string,
): number | null {
  const value = parseWholeNumber(raw)
  if (!raw.trim()) errors[field] = empty
  else if (value === null) errors[field] = 'Ingresa un número entero, sin decimales.'
  else if (value > MAX_STOCK) errors[field] = 'El número es demasiado alto.'
  return value
}

/** `mode: 'edit'` no valida el stock: se ajusta en Inventario (2B-1). */
export function validateProductForm(
  form: ProductFormValues,
  mode: 'create' | 'edit',
): { errors: Errors<ProductField>; value?: ParsedProduct } {
  const errors: Errors<ProductField> = {}
  const name = form.name.trim()
  if (name.length < 2) errors.name = 'Ingresa el nombre del producto.'
  else if (name.length > NAME_MAX) errors.name = `El nombre es demasiado largo (máximo ${NAME_MAX} caracteres).`

  const description = form.description.trim()
  if (description.length > DESCRIPTION_MAX) errors.description = 'La descripción es demasiado larga (máximo 2.000 caracteres).'

  const price = parseWholeNumber(form.price)
  if (!form.price.trim()) errors.price = 'Ingresa el precio.'
  else if (price === null) errors.price = 'Ingresa el precio en pesos, sin decimales (por ejemplo, 2.500).'
  else if (price > MAX_PRICE_CLP) errors.price = 'El precio es demasiado alto.'

  const sku = form.sku.trim()
  if (sku.length > SKU_MAX) errors.sku = `El SKU es demasiado largo (máximo ${SKU_MAX} caracteres).`

  let stock = 0
  let minimumStock = 0
  if (mode === 'create') {
    stock = wholeNumber(form.stock, errors, 'stock', 'Ingresa cuántas unidades tienes (puede ser 0).') ?? 0
    minimumStock = wholeNumber(form.minimumStock, errors, 'minimumStock', 'Ingresa el stock mínimo (puede ser 0).') ?? 0
  }

  if (Object.keys(errors).length > 0 || price === null) return { errors }
  return {
    errors,
    value: {
      fields: {
        name,
        description: description || null,
        priceClp: price,
        sku: sku || null,
        categoryId: form.categoryId ? Number(form.categoryId) : null,
        published: form.published,
      },
      stock,
      minimumStock,
    },
  }
}

/** Campos que cambiaron respecto del producto guardado (el PATCH envía solo esos). */
export function changedFields(product: Product, next: ProductInput): Partial<ProductInput> {
  const current: ProductInput = {
    name: product.name,
    description: product.description,
    priceClp: product.priceClp,
    sku: product.sku,
    categoryId: product.categoryId,
    imageUrl: product.imageUrl,
    published: product.published,
  }
  const changes: Partial<ProductInput> = {}
  for (const key of Object.keys(next) as (keyof ProductInput)[]) {
    if (next[key] !== current[key]) Object.assign(changes, { [key]: next[key] })
  }
  return changes
}
