import type { LocationQuery, LocationQueryRaw } from 'vue-router'
import { formatNumber } from '@/shared/lib/format'
import { parseWholeNumber } from '@/shared/lib/numbers'
import type { StockStatus } from '@/shared/ui'
import {
  INVENTORY_FILTERS,
  type InventoryAlerts,
  type InventoryFilter,
  type InventoryParams,
  type InventorySummary,
  type MovementType,
  type StockState,
} from '../api/inventory.api'

/** Reglas de la pantalla de inventario (spec 2B-2), sin Vue: se prueban por separado. */

export const DEFAULT_PARAMS: InventoryParams = { pagina: 1, buscar: '', estado: 'todos' }
export const MAX_STOCK = 1_000_000
export const REASON_MAX = 160

const first = (value: LocationQuery[string]): string => {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === 'string' ? raw : ''
}

const isFilter = (value: string): value is InventoryFilter => (INVENTORY_FILTERS as readonly string[]).includes(value)

/** Lee la URL tolerando valores inválidos (un enlace editado a mano vuelve al valor por defecto). */
export function paramsFromQuery(query: LocationQuery): InventoryParams {
  const page = Number(first(query.pagina))
  const estado = first(query.estado)
  return {
    pagina: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
    buscar: first(query.buscar).trim().slice(0, 100),
    estado: isFilter(estado) ? estado : 'todos',
  }
}

/** URL de la pantalla, sin los valores por defecto. */
export function queryFromParams(params: InventoryParams): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  if (params.buscar) query.buscar = params.buscar
  if (params.estado !== 'todos') query.estado = params.estado
  if (params.pagina > 1) query.pagina = String(params.pagina)
  return query
}

export const FILTER_LABELS: Record<InventoryFilter, string> = {
  todos: 'Todos',
  disponible: 'Normal',
  stock_bajo: 'Stock bajo',
  agotado: 'Agotado',
}

/** Cantidad de cada filtro según los contadores de la tienda ("Todos (6)", "Normal (4)"…). */
export function filterCount(filter: InventoryFilter, summary: InventorySummary): number {
  switch (filter) {
    case 'todos':
      return summary.total
    case 'disponible':
      return summary.normal
    case 'stock_bajo':
      return summary.lowStock
    case 'agotado':
      return summary.outOfStock
  }
}

/** Estado de la API → chip del sistema de diseño (D-26: sin el ámbar del mockup). */
export const CHIP_STATUS: Record<StockState, StockStatus> = {
  disponible: 'normal',
  stock_bajo: 'bajo',
  agotado: 'agotado',
}

const plural = (count: number, one: string, many: string) => `${formatNumber(count)} ${count === 1 ? one : many}`

/** Texto del aviso de P5, o `null` si no hay alertas. */
export function alertMessage(summary: Pick<InventorySummary, 'lowStock' | 'outOfStock'>): string | null {
  const { lowStock, outOfStock } = summary
  if (lowStock === 0 && outOfStock === 0) return null
  const parts: string[] = []
  if (outOfStock > 0) parts.push(plural(outOfStock, 'producto agotado', 'productos agotados'))
  if (lowStock > 0) {
    parts.push(
      outOfStock > 0
        ? `${formatNumber(lowStock)} con stock bajo`
        : plural(lowStock, 'producto con stock bajo', 'productos con stock bajo'),
    )
  }
  return `${parts.join(' y ')}. Revisa y repón antes de que se agoten.`
}

/** Filtro al que lleva "Ver productos": primero el stock bajo; si solo hay agotados, esos. */
export const alertFilter = (summary: Pick<InventorySummary, 'lowStock' | 'outOfStock'>): InventoryFilter =>
  summary.lowStock > 0 ? 'stock_bajo' : 'agotado'

/** Líneas del panel de la campana (decisión 2.a). */
export function bellLines(alerts: InventoryAlerts): { filter: InventoryFilter; label: string }[] {
  const lines: { filter: InventoryFilter; label: string }[] = []
  if (alerts.outOfStock > 0) lines.push({ filter: 'agotado', label: plural(alerts.outOfStock, 'agotado', 'agotados') })
  if (alerts.lowStock > 0) {
    lines.push({ filter: 'stock_bajo', label: `${formatNumber(alerts.lowStock)} con stock bajo` })
  }
  return lines
}

export const unitsLabel = (count: number): string => plural(count, 'unidad', 'unidades')

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  entrada: 'Reposición',
  salida: 'Venta',
  ajuste: 'Corrección',
}

/** Cantidad con signo para el historial: "+12", "−3" (signo menos tipográfico). */
export const signedQuantity = (quantity: number): string =>
  quantity > 0 ? `+${formatNumber(quantity)}` : `−${formatNumber(Math.abs(quantity))}`

const dateFormatter = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Fecha del movimiento en la hora de Chile. */
export const formatMovementDate = (iso: string): string => dateFormatter.format(new Date(iso))

export type Errors<F extends string> = Partial<Record<F, string>>

/** Reponer: cantidad entera de 1 a 1.000.000 (con el resultado bajo el máximo) y motivo opcional. */
export function validateRestock(
  values: { quantity: string; reason: string },
  current: number,
): { value: { quantity: number; reason: string | null } } | { errors: Errors<'quantity' | 'reason'> } {
  const errors: Errors<'quantity' | 'reason'> = {}
  const quantity = parseWholeNumber(values.quantity)
  if (values.quantity.trim() === '') errors.quantity = 'Ingresa cuántas unidades llegaron.'
  else if (quantity === null) errors.quantity = 'Ingresa la cantidad como número entero, sin decimales.'
  else if (quantity < 1) errors.quantity = 'La cantidad debe ser al menos 1.'
  else if (current + quantity > MAX_STOCK) errors.quantity = 'Con esta cantidad pasarías de 1.000.000 unidades.'
  const reason = values.reason.trim()
  if (reason.length > REASON_MAX) errors.reason = 'El motivo es demasiado largo (máximo 160 caracteres).'
  if (Object.keys(errors).length > 0 || quantity === null) return { errors }
  return { value: { quantity, reason: reason === '' ? null : reason } }
}

/** Corregir: el valor real (entero ≥ 0, distinto del actual) y un motivo de 3 a 160 caracteres. */
export function validateAdjust(
  values: { stock: string; reason: string },
  current: number,
): { value: { stock: number; reason: string } } | { errors: Errors<'stock' | 'reason'> } {
  const errors: Errors<'stock' | 'reason'> = {}
  const stock = parseWholeNumber(values.stock)
  if (values.stock.trim() === '') errors.stock = 'Ingresa cuántas unidades tienes realmente.'
  else if (stock === null) errors.stock = 'Ingresa el stock como número entero, sin decimales.'
  else if (stock > MAX_STOCK) errors.stock = 'El stock no puede pasar de 1.000.000.'
  else if (stock === current) {
    errors.stock = current === 1 ? 'Ya tienes 1 unidad registrada.' : `Ya tienes ${formatNumber(current)} unidades registradas.`
  }
  const reason = values.reason.trim()
  if (reason.length < 3) errors.reason = 'Indica el motivo de la corrección (por ejemplo, "Conteo").'
  else if (reason.length > REASON_MAX) errors.reason = 'El motivo es demasiado largo (máximo 160 caracteres).'
  if (Object.keys(errors).length > 0 || stock === null) return { errors }
  return { value: { stock, reason } }
}

/** Stock mínimo: entero de 0 a 1.000.000. Devuelve el número o el mensaje de error. */
export function parseMinimum(value: string): { value: number } | { error: string } {
  if (value.trim() === '') return { error: 'Ingresa el stock mínimo (puede ser 0).' }
  const minimum = parseWholeNumber(value)
  if (minimum === null) return { error: 'Ingresa el mínimo como número entero, sin decimales.' }
  if (minimum > MAX_STOCK) return { error: 'El mínimo no puede pasar de 1.000.000.' }
  return { value: minimum }
}
