import type { ApiError } from '@/app/http'
import { PAYMENT_METHODS, type PaymentMethod } from '@/features/store'
import { formatCLP, formatNumber } from '@/shared/lib/format'

/** Lógica pura de la vitrina (spec 3B-2): colores de la cabecera, formulario, errores y aviso por WhatsApp. */

// ---- Cabecera con el color de la tienda (decisión 3) ----

type Rgb = [number, number, number]

const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i
/** Blanco (`on-primary`) y gris oscuro (`on-surface`) de main.css, como componentes RGB. */
const LIGHT_TEXT: Rgb = [255, 255, 255]
const DARK_TEXT: Rgb = [31, 41, 55]
const MIN_CONTRAST = 4.5

function parseColor(value: string | null): Rgb | null {
  const match = value ? HEX.exec(value.trim()) : null
  return match ? [parseInt(match[1] ?? '', 16), parseInt(match[2] ?? '', 16), parseInt(match[3] ?? '', 16)] : null
}

/** Luminancia relativa (WCAG 2.1). */
function luminance([r, g, b]: Rgb): number {
  const channel = (value: number) => {
    const c = value / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

export interface HeaderTheme {
  /** Color de fondo (dato de la tienda) o `null` = el primario de la marca. */
  background: string | null
  /** Clase de texto con contraste ≥ 4,5:1 sobre ese fondo. */
  textClass: 'text-on-primary' | 'text-on-surface'
}

/**
 * El color primario de la tienda si es `#RRGGBB` y algún texto (claro u oscuro) se lee sobre él;
 * si no, el primario de la marca con texto claro.
 */
export function headerTheme(primaryColor: string | null): HeaderTheme {
  const color = parseColor(primaryColor)
  if (color && primaryColor) {
    if (contrastRatio(color, LIGHT_TEXT) >= MIN_CONTRAST) return { background: primaryColor, textClass: 'text-on-primary' }
    if (contrastRatio(color, DARK_TEXT) >= MIN_CONTRAST) return { background: primaryColor, textClass: 'text-on-surface' }
  }
  return { background: null, textClass: 'text-on-primary' }
}

/** Inicial del nombre para cuando la tienda no tiene logo. */
export const storeInitial = (name: string): string => (name.trim().at(0) ?? '?').toLocaleUpperCase('es-CL')

// ---- Textos ----

/** "a, b y c". */
export function joinList(items: readonly string[], last = 'y'): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} ${last} ${items.at(-1)}`
}

/** "Pagas directamente a la tienda: Efectivo o Transferencia." (vacío si la tienda no indicó medios). */
export function paymentText(methods: readonly PaymentMethod[]): string {
  if (methods.length === 0) return ''
  return `Pagas directamente a la tienda: ${joinList(methods.map((method) => PAYMENT_METHODS[method]), 'o')}.`
}

/** "Ver pedido (3) · $13.200". */
export const cartBarLabel = (units: number, totalClp: number): string => `Ver pedido (${formatNumber(units)}) · ${formatCLP(totalClp)}`

/** Lo que se anuncia al cambiar una cantidad: "Agregaste Hallulla (2 en tu pedido)". */
export function quantityAnnouncement(name: string, before: number, after: number): string {
  if (after === 0) return `Quitaste ${name} de tu pedido.`
  return after > before ? `Agregaste ${name} (${formatNumber(after)} en tu pedido).` : `${name}: ${formatNumber(after)} en tu pedido.`
}

// ---- Formulario (decisión 3 de 3B-1) ----

export const NAME_MAX = 140
export const EMAIL_MAX = 150

export interface CheckoutForm {
  customerName: string
  customerPhone: string
  customerEmail: string
}

export type CheckoutField = keyof CheckoutForm
export type CheckoutErrors = Partial<Record<CheckoutField, string>>

/** Mismo criterio que la API: celular chileno, con o sin +56, espacios y guiones. */
export function normalizePhone(value: string): string | null {
  const digits = value.replace(/[\s().-]/g, '').replace(/^\+?56/, '')
  return /^9\d{8}$/.test(digits) ? digits : null
}

/** `9 8765 4321` para mostrar el celular ya normalizado. */
export function displayPhone(value: string): string {
  const digits = normalizePhone(value)
  return digits ? `${digits.slice(0, 1)} ${digits.slice(1, 5)} ${digits.slice(5)}` : value.trim()
}

export function validateCheckout(form: CheckoutForm): CheckoutErrors {
  const errors: CheckoutErrors = {}
  const name = form.customerName.trim()
  if (name.length < 2) errors.customerName = 'Ingresa tu nombre.'
  else if (name.length > NAME_MAX) errors.customerName = 'El nombre es demasiado largo (máximo 140 caracteres).'
  if (!form.customerPhone.trim()) errors.customerPhone = 'Ingresa tu celular.'
  else if (!normalizePhone(form.customerPhone)) errors.customerPhone = 'Ingresa un celular chileno de 9 dígitos que empiece con 9.'
  const email = form.customerEmail.trim()
  if (email && (email.length > EMAIL_MAX || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    errors.customerEmail = 'Ingresa un correo válido.'
  }
  return errors
}

export interface CheckoutFailure {
  /** Mensaje general (arriba del formulario); `null` si todo quedó en campos o líneas. */
  message: string | null
  fields: CheckoutErrors
  /** Error de cada línea por id de producto. */
  byLine: Record<string, string>
  /** La tienda dejó de estar disponible (404). */
  storeGone: boolean
  /** Error de red o del servidor: se puede reintentar tal cual. */
  retryable: boolean
}

const FIELDS: readonly CheckoutField[] = ['customerName', 'customerPhone', 'customerEmail']
const LINE_PATH = /^items\.(\d+)\.(productId|quantity)$/

/**
 * Ubica los errores de la API (spec 3B-1): 409 de stock y 422 de un producto en su línea, 422 de un
 * campo en ese campo, 429 y 404 con su propio mensaje.
 */
export function checkoutFailure(error: ApiError, sentProductIds: readonly string[]): CheckoutFailure {
  const failure: CheckoutFailure = { message: null, fields: {}, byLine: {}, storeGone: false, retryable: false }
  if (error.kind === 'network' || error.status >= 500) {
    return { ...failure, message: error.detail, retryable: true }
  }
  if (error.status === 404) {
    return { ...failure, storeGone: true, message: 'Esta tienda ya no está disponible. Tu pedido no se envió.' }
  }
  if (error.status === 429) {
    return { ...failure, message: 'Hiciste varios pedidos seguidos. Espera un rato o escríbele a la tienda.' }
  }
  for (const entry of error.errors) {
    const line = LINE_PATH.exec(entry.path)
    const productId = line ? sentProductIds[Number(line[1])] : undefined
    if (productId) failure.byLine[productId] ??= entry.message
    else if ((FIELDS as readonly string[]).includes(entry.path)) failure.fields[entry.path as CheckoutField] ??= entry.message
  }
  const placed = Object.keys(failure.byLine).length + Object.keys(failure.fields).length
  if (placed === 0) failure.message = error.detail
  else if (Object.keys(failure.byLine).length > 0) failure.message = 'Revisa los productos marcados en tu pedido.'
  return failure
}

// ---- Confirmación (decisión 5 de 3B-1) ----

export interface ConfirmedOrder {
  storeName: string
  storeWhatsapp: string | null
  orderCode: string
  customerName: string
  lines: { name: string; quantity: number }[]
  totalClp: number
}

/** "Hola Panadería Doña Rosa, hice el pedido <código> en tu vitrina: 6 Hallulla y 4 Marraqueta. Total: $13.200. Soy Camila Rojas." */
export function noticeMessage(order: ConfirmedOrder): string {
  const lines = joinList(order.lines.map((line) => `${formatNumber(line.quantity)} ${line.name}`))
  return `Hola ${order.storeName}, hice el pedido ${order.orderCode} en tu vitrina: ${lines}. Total: ${formatCLP(order.totalClp)}. Soy ${order.customerName}.`
}

/** `wa.me` al número de la tienda con el mensaje listo; `null` si la tienda no tiene número (decisión 5). */
export function noticeLink(order: ConfirmedOrder): string | null {
  const digits = (order.storeWhatsapp ?? '').replace(/\D/g, '')
  if (digits.length < 8) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(noticeMessage(order))}`
}
