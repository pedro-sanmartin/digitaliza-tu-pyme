import { describe, expect, it } from 'vitest'
import {
  DAILY_TOTAL_MAX,
  DAILY_TOTAL_MIN,
  HISTORY_WEEKS,
  LAST_WEEK_DAILY_TOTALS,
  orderTotal,
  type ProductKey,
} from '../../src/modules/demo/demo-data.js'
import { seededRandom } from '../../src/modules/demo/random.js'
import { buildSalesHistory, exactItems, MAX_ORDERS_PER_DAY, MIN_ORDERS_PER_DAY } from '../../src/modules/demo/sales-history.js'
import { addDays, calendarDateIn, zonedInstant } from '../../src/modules/demo/zoned-time.js'

const TZ = 'America/Santiago'

describe('zoned-time: "hoy" es el día de Chile (riesgo de la spec 0E-1)', () => {
  it('a las 23:30 de Chile en invierno (UTC−4) ya es el día siguiente en UTC, pero sigue siendo hoy en Chile', () => {
    const instant = new Date('2026-07-16T03:30:00Z') // 15-07 23:30 en Santiago
    expect(calendarDateIn(instant, TZ)).toEqual({ year: 2026, month: 7, day: 15 })
  })

  it('zonedInstant respeta el horario de verano (UTC−3) y de invierno (UTC−4)', () => {
    expect(zonedInstant({ year: 2026, month: 12, day: 17 }, 8 * 60, TZ).toISOString()).toBe('2026-12-17T11:00:00.000Z')
    expect(zonedInstant({ year: 2026, month: 7, day: 15 }, 8 * 60, TZ).toISOString()).toBe('2026-07-15T12:00:00.000Z')
  })

  it('addDays cruza meses y años', () => {
    expect(addDays({ year: 2026, month: 1, day: 1 }, -1)).toEqual({ year: 2025, month: 12, day: 31 })
  })
})

describe('exactItems', () => {
  it('arma exactamente el monto con panes y empanadas', () => {
    for (const amount of [1_200, 2_700, 4_800, 9_000]) {
      const items = exactItems(amount)
      expect(items).not.toBeNull()
      expect(orderTotal(items ?? [])).toBe(amount)
    }
  })

  it('devuelve null si no hay combinación posible', () => {
    expect(exactItems(100)).toBeNull()
    expect(exactItems(1_250)).toBeNull()
  })
})

describe('historial de ventas (criterio 3)', () => {
  const history = buildSalesHistory(seededRandom(20_261_217), 4_800)
  const totals = history.map((day) => day.reduce((sum, order) => sum + orderTotal(order.items), 0))

  it(`${HISTORY_WEEKS} semanas, con los 7 montos de P7 al final (hoy descuenta el pedido ya entregado)`, () => {
    expect(history).toHaveLength(HISTORY_WEEKS * 7)
    expect(totals.slice(-7, -1)).toEqual(LAST_WEEK_DAILY_TOTALS.slice(0, -1))
    expect(totals.at(-1)).toBe(45_000 - 4_800)
  })

  it('la semana anterior suma $241.500 (~ +18 % de variación) y todo día está entre $32.000 y $50.000', () => {
    expect(totals.slice(-14, -7).reduce((sum, value) => sum + value, 0)).toBe(241_500)
    for (const total of totals.slice(0, -1)) {
      expect(total).toBeGreaterThanOrEqual(DAILY_TOTAL_MIN)
      expect(total).toBeLessThanOrEqual(DAILY_TOTAL_MAX)
    }
  })

  it(`entre ${MIN_ORDERS_PER_DAY} y ${MAX_ORDERS_PER_DAY} pedidos por día`, () => {
    for (const day of history) {
      expect(day.length).toBeGreaterThanOrEqual(MIN_ORDERS_PER_DAY)
      expect(day.length).toBeLessThanOrEqual(MAX_ORDERS_PER_DAY)
    }
  })

  it('ranking por unidades de P7 y canales cerca de 60 / 30 / 10 %', () => {
    const units = new Map<ProductKey, number>()
    const channels = new Map<string, number>()
    let orders = 0
    for (const order of history.flat()) {
      orders += 1
      channels.set(order.channel, (channels.get(order.channel) ?? 0) + 1)
      for (const item of order.items) units.set(item.product, (units.get(item.product) ?? 0) + item.quantity)
    }
    const ranking = [...units].sort((a, b) => b[1] - a[1]).map(([product]) => product)
    expect(ranking).toEqual(['marraqueta', 'hallulla', 'pan_amasado', 'empanada_pino', 'torta_chocolate'])
    const share = (channel: string) => ((channels.get(channel) ?? 0) / orders) * 100
    expect(share('tienda_fisica')).toBeGreaterThan(50)
    expect(share('tienda_fisica')).toBeLessThan(70)
    expect(share('web')).toBeGreaterThan(20)
    expect(share('web')).toBeLessThan(40)
    expect(share('whatsapp')).toBeGreaterThan(4)
    expect(share('whatsapp')).toBeLessThan(16)
  })

  it('es determinista: la misma semilla da el mismo historial', () => {
    expect(buildSalesHistory(seededRandom(20_261_217), 4_800)).toEqual(history)
  })
})
