import {
  DAILY_TOTAL_MAX,
  DAILY_TOTAL_MIN,
  HISTORY_CUSTOMERS,
  HISTORY_WEEKS,
  LAST_WEEK_DAILY_TOTALS,
  PREVIOUS_WEEK_DAILY_TOTALS,
  PRICE_BY_KEY,
  orderTotal,
  type Channel,
  type DemoOrderItem,
  type ProductKey,
} from './demo-data.js'
import { randomInt, weightedPick, type Random } from './random.js'

/**
 * Historial de ventas de la demo (spec 0E-1): 8 semanas de pedidos entregados cuyo total por día
 * es exactamente el objetivo. Determinista: depende solo del generador con semilla.
 */

export interface HistoryOrder {
  customer: string
  channel: Channel
  items: DemoOrderItem[]
}

export const MIN_ORDERS_PER_DAY = 4
export const MAX_ORDERS_PER_DAY = 9
const ROUNDING = 500

// Frecuencia y cantidades: dan el ranking por unidades de P7 (Marraqueta > Hallulla > Pan amasado > Empanada > Torta).
const PRODUCT_WEIGHTS: readonly (readonly [ProductKey, number])[] = [
  ['marraqueta', 40],
  ['hallulla', 30],
  ['pan_amasado', 22],
  ['empanada_pino', 12],
  ['torta_chocolate', 6],
]
const QUANTITY_RANGE: Readonly<Partial<Record<ProductKey, readonly [number, number]>>> = {
  marraqueta: [2, 8],
  hallulla: [2, 8],
  pan_amasado: [1, 5],
  empanada_pino: [1, 4],
  torta_chocolate: [1, 1],
}
// P7: tienda física 60 %, pedidos web 30 %, WhatsApp 10 %.
const CHANNEL_WEIGHTS: readonly (readonly [Channel, number])[] = [
  ['tienda_fisica', 60],
  ['web', 30],
  ['whatsapp', 10],
]
// El último pedido del día completa el monto exacto con panes y empanadas (todos los montos son múltiplos
// de $100). Sin sopaipillas: el historial respeta el ranking de P7 y hoy están agotadas.
const FILLERS: readonly ProductKey[] = ['marraqueta', 'hallulla', 'pan_amasado', 'empanada_pino']
const MAX_FILLER_UNITS = 20

/** Montos objetivo por día, del más antiguo a hoy: 6 semanas al azar, la semana anterior y los últimos 7 días (P7). */
export function dailyTargets(random: Random): number[] {
  const randomWeeks = (HISTORY_WEEKS - 2) * 7
  const steps = (DAILY_TOTAL_MAX - DAILY_TOTAL_MIN) / ROUNDING
  const older = Array.from({ length: randomWeeks }, () => DAILY_TOTAL_MIN + randomInt(random, 0, steps) * ROUNDING)
  return [...older, ...PREVIOUS_WEEK_DAILY_TOTALS, ...LAST_WEEK_DAILY_TOTALS]
}

function randomOrderItems(random: Random): DemoOrderItem[] {
  const lines = weightedPick(random, [
    [1, 55],
    [2, 35],
    [3, 10],
  ] as const)
  const items = new Map<ProductKey, number>()
  for (let line = 0; line < lines; line += 1) {
    const product = weightedPick(random, PRODUCT_WEIGHTS)
    const [min, max] = QUANTITY_RANGE[product] ?? [1, 1]
    items.set(product, (items.get(product) ?? 0) + randomInt(random, min, max))
  }
  return [...items].map(([product, quantity]) => ({ product, quantity }))
}

/**
 * Combinación de productos que suma exactamente `amount` con la menor cantidad de unidades
 * (programación dinámica sobre múltiplos de $100). `null` si no existe con pocas unidades.
 */
export function exactItems(amount: number): DemoOrderItem[] | null {
  const unit = 100
  if (amount <= 0 || amount % unit !== 0) return null
  const size = amount / unit
  const best = new Array<number>(size + 1).fill(Number.POSITIVE_INFINITY)
  const choice = new Array<ProductKey | null>(size + 1).fill(null)
  best[0] = 0
  for (let value = 1; value <= size; value += 1) {
    for (const product of FILLERS) {
      const step = PRICE_BY_KEY[product] / unit
      const previous = value - step
      if (previous < 0) continue
      const candidate = (best[previous] ?? Number.POSITIVE_INFINITY) + 1
      if (candidate < (best[value] ?? Number.POSITIVE_INFINITY)) {
        best[value] = candidate
        choice[value] = product
      }
    }
  }
  if ((best[size] ?? Number.POSITIVE_INFINITY) > MAX_FILLER_UNITS) return null
  const counts = new Map<ProductKey, number>()
  for (let value = size; value > 0; ) {
    const product = choice[value]
    if (!product) return null
    counts.set(product, (counts.get(product) ?? 0) + 1)
    value -= PRICE_BY_KEY[product] / unit
  }
  return [...counts].map(([product, quantity]) => ({ product, quantity }))
}

function tryBuildDay(random: Random, target: number): HistoryOrder[] | null {
  const itemsList: DemoOrderItem[][] = []
  let remaining = target
  for (let attempts = 0; remaining > 9_000 && attempts < 40; attempts += 1) {
    const items = randomOrderItems(random)
    const total = orderTotal(items)
    if (total > remaining - 1_500) continue
    itemsList.push(items)
    remaining -= total
  }
  const last = exactItems(remaining)
  if (!last) return null
  itemsList.push(last)
  if (itemsList.length < MIN_ORDERS_PER_DAY || itemsList.length > MAX_ORDERS_PER_DAY) return null
  return itemsList.map((items) => ({
    items,
    channel: weightedPick(random, CHANNEL_WEIGHTS),
    customer: HISTORY_CUSTOMERS[randomInt(random, 0, HISTORY_CUSTOMERS.length - 1)] ?? 'Cliente',
  }))
}

/** Pedidos de un día que suman exactamente `target`. */
export function buildDay(random: Random, target: number): HistoryOrder[] {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const day = tryBuildDay(random, target)
    if (day) return day
  }
  throw new Error(`No se pudo armar un día de ventas por $${target}`)
}

/**
 * Historial completo, del día más antiguo a hoy. `todayAlreadySold` se descuenta del objetivo de hoy
 * (el pedido activo ya entregado de P6 cuenta como venta del día).
 */
export function buildSalesHistory(random: Random, todayAlreadySold = 0): HistoryOrder[][] {
  const targets = dailyTargets(random)
  return targets.map((target, index) => buildDay(random, index === targets.length - 1 ? target - todayAlreadySold : target))
}
