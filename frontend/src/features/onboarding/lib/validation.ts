import { STORE_CATEGORIES, type PaymentMethod, type StoreCategory } from '@/features/store'

/** Validación en el cliente de los pasos (spec 1B-2). La API valida lo mismo (spec 1B-1). */

export type Errors<F extends string> = Partial<Record<F, string>>

export const NAME_MAX = 140
const PRODUCT_NAME_MAX = 160
const MAX_PRICE_CLP = 99_999_999
const MAX_STOCK = 1_000_000

/** Celular chileno después del +56: 9 dígitos que empiezan en 9 (se aceptan espacios y guiones). */
export function isChileanMobile(value: string): boolean {
  return /^9\d{8}$/.test(value.replace(/[\s-]/g, ''))
}

export const isStoreCategory = (value: string): value is StoreCategory => value in STORE_CATEGORIES

export interface IdentityForm {
  name: string
  category: string
  whatsapp: string
}

export function validateIdentity(form: IdentityForm): Errors<keyof IdentityForm> {
  const errors: Errors<keyof IdentityForm> = {}
  const name = form.name.trim()
  if (name.length < 2) errors.name = 'Ingresa el nombre de tu negocio.'
  else if (name.length > NAME_MAX) errors.name = `El nombre es demasiado largo (máximo ${NAME_MAX} caracteres).`
  if (!isStoreCategory(form.category)) errors.category = 'Selecciona un rubro.'
  if (!form.whatsapp.trim()) errors.whatsapp = 'Ingresa tu teléfono de WhatsApp.'
  else if (!isChileanMobile(form.whatsapp)) errors.whatsapp = 'Ingresa un celular chileno de 9 dígitos que empiece con 9.'
  return errors
}

/**
 * Entero escrito "a la chilena": `2.500`, `2500` o `2 500` → 2500. Decimales, signos o letras → null
 * (los montos son enteros en CLP, RB-07).
 */
export function parseWholeNumber(value: string): number | null {
  const compact = value.trim().replace(/[\s.]/g, '')
  if (!/^\d{1,9}$/.test(compact)) return null
  return Number(compact)
}

export interface ProductForm {
  name: string
  price: string
  stock: string
}

export interface ParsedProduct {
  name: string
  priceClp: number
  stock: number
}

export function validateProduct(form: ProductForm): { errors: Errors<keyof ProductForm>; value?: ParsedProduct } {
  const errors: Errors<keyof ProductForm> = {}
  const name = form.name.trim()
  if (name.length < 2) errors.name = 'Ingresa el nombre del producto.'
  else if (name.length > PRODUCT_NAME_MAX) errors.name = `El nombre es demasiado largo (máximo ${PRODUCT_NAME_MAX} caracteres).`

  const price = parseWholeNumber(form.price)
  if (!form.price.trim()) errors.price = 'Ingresa el precio.'
  else if (price === null) errors.price = 'Ingresa el precio en pesos, sin decimales (por ejemplo, 2.500).'
  else if (price > MAX_PRICE_CLP) errors.price = 'El precio es demasiado alto.'

  const stock = parseWholeNumber(form.stock)
  if (!form.stock.trim()) errors.stock = 'Ingresa cuántas unidades tienes (puede ser 0).'
  else if (stock === null) errors.stock = 'Ingresa un número entero, sin decimales.'
  else if (stock > MAX_STOCK) errors.stock = 'El stock es demasiado alto.'

  if (Object.keys(errors).length > 0 || price === null || stock === null) return { errors }
  return { errors, value: { name, priceClp: price, stock } }
}

/** El formulario del producto tiene algo escrito ("Guardar y continuar después" lo guarda solo si es así). */
export const hasProductInput = (form: ProductForm): boolean =>
  [form.name, form.price, form.stock].some((value) => value.trim() !== '')

export function validatePayments(methods: readonly PaymentMethod[]): Errors<'paymentMethods'> {
  return methods.length === 0 ? { paymentMethods: 'Elige al menos una forma de recibir pagos.' } : {}
}
