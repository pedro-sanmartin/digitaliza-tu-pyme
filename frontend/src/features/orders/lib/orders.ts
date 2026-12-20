import type { LocationQuery, LocationQueryRaw } from 'vue-router'
import { formatNumber } from '@/shared/lib/format'
import { parseWholeNumber } from '@/shared/lib/numbers'
import type { OrderStatus } from '@/shared/ui'
import {
  ORDER_FILTERS,
  type OrderChannel,
  type OrderFilter,
  type OrderLinePreview,
  type OrderParams,
  type OrderSummary,
  type TargetStatus,
} from '../api/orders.api'

/** Reglas de la pantalla de pedidos (spec 3A-2), sin Vue: se prueban por separado. */

export const DEFAULT_PARAMS: OrderParams = { pagina: 1, buscar: '', estado: 'todos' }
export const REASON_MAX = 160
export const NAME_MAX = 140
export const EMAIL_MAX = 150
export const MAX_LINES = 30
export const MAX_QUANTITY = 1_000_000

const first = (value: LocationQuery[string]): string => {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === 'string' ? raw : ''
}

const isFilter = (value: string): value is OrderFilter => (ORDER_FILTERS as readonly string[]).includes(value)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Lee la URL tolerando valores inválidos (un enlace editado a mano vuelve al valor por defecto). */
export function paramsFromQuery(query: LocationQuery): OrderParams {
  const page = Number(first(query.pagina))
  const estado = first(query.estado)
  return {
    pagina: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
    buscar: first(query.buscar).trim().slice(0, 100),
    estado: isFilter(estado) ? estado : 'todos',
  }
}

/** Pedido abierto en el diálogo (`?pedido=`); `null` si falta o no es un id válido. */
export function openOrderFromQuery(query: LocationQuery): string | null {
  const id = first(query.pedido)
  return UUID.test(id) ? id : null
}

/** URL de la pantalla, sin los valores por defecto. */
export function queryFromParams(params: OrderParams, openOrder: string | null = null): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  if (params.buscar) query.buscar = params.buscar
  if (params.estado !== 'todos') query.estado = params.estado
  if (params.pagina > 1) query.pagina = String(params.pagina)
  if (openOrder) query.pedido = openOrder
  return query
}

export const FILTER_LABELS: Record<OrderFilter, string> = {
  todos: 'Todos',
  nuevo: 'Nuevos',
  en_preparacion: 'En preparación',
  despachado: 'Despachados',
  entregado: 'Entregados',
  cancelado: 'Cancelados',
}

/** Cantidad de cada filtro según los contadores de la tienda ("Todos (22)", "Nuevos (3)"…). */
export const filterCount = (filter: OrderFilter, summary: OrderSummary): number =>
  filter === 'todos' ? summary.total : summary[filter]

export const CHANNEL_LABELS: Record<OrderChannel, string> = {
  web: 'Vitrina web',
  whatsapp: 'WhatsApp',
  tienda_fisica: 'Tienda física',
}

/** "10 Hallulla + 5 Empanada de pino"; sin líneas, "Sin productos". */
export function linesSummary(lines: OrderLinePreview[]): string {
  if (lines.length === 0) return 'Sin productos'
  return lines.map((line) => `${formatNumber(line.quantity)} ${line.name}`).join(' + ')
}

export interface NextAction {
  target: TargetStatus
  label: string
}

/** Botón del siguiente paso en la lista (mockup P6); entregados y cancelados no tienen. */
export function nextAction(status: OrderStatus): NextAction | null {
  switch (status) {
    case 'nuevo':
      return { target: 'en_preparacion', label: 'Aceptar' }
    case 'en_preparacion':
      return { target: 'despachado', label: 'Marcar despachado' }
    case 'despachado':
      return { target: 'entregado', label: 'Marcar entregado' }
    default:
      return null
  }
}

export const ACTION_LABELS: Record<TargetStatus, string> = {
  en_preparacion: 'Aceptar',
  despachado: 'Marcar despachado',
  entregado: 'Marcar entregado',
  cancelado: 'Cancelar pedido',
}

/** Decisión 1: despachar y cancelar piden confirmación; aceptar y entregar no. */
export const needsConfirmation = (target: TargetStatus): target is 'despachado' | 'cancelado' =>
  target === 'despachado' || target === 'cancelado'

const DONE: Record<TargetStatus, string> = {
  en_preparacion: 'aceptado',
  despachado: 'despachado',
  entregado: 'entregado',
  cancelado: 'cancelado',
}

/** "Pedido <código> despachado". */
export const doneMessage = (orderCode: string, target: TargetStatus): string => `Pedido ${orderCode} ${DONE[target]}`

/** "Se descontarán: 2 Marraqueta, 1 Torta de chocolate" (decisión 1). */
export function dispatchPreview(lines: OrderLinePreview[]): string {
  return `Se descontarán de tu stock: ${lines.map((line) => `${formatNumber(line.quantity)} ${line.name}`).join(', ')}.`
}

/** `wa.me` con solo los dígitos del número (`+56987654321` → `56987654321`). */
export function whatsappLink(phone: string | null): string | null {
  const digits = (phone ?? '').replace(/\D/g, '')
  return digits.length >= 8 ? `https://wa.me/${digits}` : null
}

/** `+56987654321` → `+56 9 8765 4321`. */
export function formatPhone(phone: string): string {
  const match = /^\+56(9)(\d{4})(\d{4})$/.exec(phone)
  return match ? `+56 ${match[1]} ${match[2]} ${match[3]}` : phone
}

const dateFormatter = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** "18 dic 2026, 14:30" en la hora de Chile (armado por partes: los separadores cambian según ICU). */
export function formatOrderDateTime(iso: string): string {
  const parts = dateFormatter.formatToParts(new Date(iso))
  const part = (type: Intl.DateTimeFormatPartTypes): string => parts.find((entry) => entry.type === type)?.value ?? ''
  return `${part('day')} ${part('month').replace('.', '')} ${part('year')}, ${part('hour')}:${part('minute')}`
}

// ---- Pedido manual (decisión 2) ----

export interface DraftLine {
  productId: string
  name: string
  priceClp: number
  available: number
  /** Texto del campo de cantidad. */
  quantity: string
}

export interface DraftOrder {
  customerName: string
  customerPhone: string
  customerEmail: string
  channel: 'whatsapp' | 'tienda_fisica' | ''
  lines: DraftLine[]
}

export type DraftErrors = Partial<Record<'customerName' | 'customerPhone' | 'customerEmail' | 'channel' | 'lines', string>> & {
  /** Error de cada línea por id de producto. */
  byLine?: Record<string, string>
}

const PHONE = /^9\d{8}$/

/** Mismo criterio que la API: celular chileno, con o sin +56, espacios y guiones. */
export function validPhone(value: string): boolean {
  const digits = value.replace(/[\s().-]/g, '').replace(/^\+?56/, '')
  return PHONE.test(digits)
}

export const lineQuantity = (line: DraftLine): number | null => parseWholeNumber(line.quantity)

/** Total en vivo; las líneas con cantidad inválida no suman. */
export function draftTotal(lines: DraftLine[]): number {
  return lines.reduce((sum, line) => sum + (lineQuantity(line) ?? 0) * line.priceClp, 0)
}

export function validateDraft(draft: DraftOrder): DraftErrors {
  const errors: DraftErrors = {}
  const name = draft.customerName.trim()
  if (name.length < 2) errors.customerName = 'Ingresa el nombre del cliente.'
  else if (name.length > NAME_MAX) errors.customerName = 'El nombre es demasiado largo (máximo 140 caracteres).'
  if (draft.customerPhone.trim() && !validPhone(draft.customerPhone)) {
    errors.customerPhone = 'Ingresa un celular chileno de 9 dígitos que empiece con 9.'
  }
  const email = draft.customerEmail.trim()
  if (email && (email.length > EMAIL_MAX || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    errors.customerEmail = 'Ingresa un correo válido.'
  }
  if (!draft.channel) errors.channel = 'Indica si el pedido llegó por WhatsApp o en la tienda física.'
  if (draft.lines.length === 0) errors.lines = 'Agrega al menos un producto.'
  else if (draft.lines.length > MAX_LINES) errors.lines = `Un pedido puede tener hasta ${MAX_LINES} productos.`

  const byLine: Record<string, string> = {}
  for (const line of draft.lines) {
    const quantity = lineQuantity(line)
    if (quantity === null || quantity < 1) byLine[line.productId] = 'Ingresa una cantidad entera de al menos 1.'
    else if (quantity > MAX_QUANTITY) byLine[line.productId] = 'La cantidad no puede pasar de 1.000.000.'
    else if (quantity > line.available) {
      byLine[line.productId] =
        line.available === 1 ? 'Solo queda 1 unidad.' : `Solo quedan ${formatNumber(line.available)} unidades.`
    }
  }
  if (Object.keys(byLine).length > 0) errors.byLine = byLine
  return errors
}

export const hasErrors = (errors: DraftErrors): boolean =>
  Object.entries(errors).some(([key, value]) => (key === 'byLine' ? Object.keys(value as object).length > 0 : Boolean(value)))
