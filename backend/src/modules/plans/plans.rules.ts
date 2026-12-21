import { addDays, calendarDateIn, startOfDay, STORE_TIME_ZONE, type CalendarDate } from '../../shared/zoned-time.js'

/** Reglas puras de planes y suscripciones (spec 4A-1). Sin base de datos: se prueban con fechas fijas. */

export const FREE_PLAN = 'gratuito'
export const ADVANCED_PLAN = 'emprendedor'
/** Meses que se pueden activar de una vez (script del equipo y, luego, los pagos). */
export const MAX_TERM_MONTHS = 12
/** Aviso "por vencer" desde 3 días antes (decisión 4). */
export const EXPIRING_NOTICE_DAYS = 3
/** Aviso "venció" durante los 7 días siguientes al vencimiento. */
export const EXPIRED_NOTICE_DAYS = 7

export const isoDate = (date: CalendarDate): string =>
  `${String(date.year).padStart(4, '0')}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`

const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** Suma meses calendario; si el día no existe en el mes de destino, el último día del mes (31 ene + 1 → 28 o 29 feb). */
export function addMonths(date: CalendarDate, months: number): CalendarDate {
  const index = date.year * 12 + (date.month - 1) + months
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return { year, month, day: Math.min(date.day, daysInMonth(year, month)) }
}

export interface Term {
  /** Último día de vigencia en Chile. */
  lastDay: CalendarDate
  /** Medianoche de Chile al terminar `lastDay` (decisión 4). */
  endsAt: Date
}

const termEndingOn = (lastDay: CalendarDate): Term => ({
  lastDay,
  endsAt: startOfDay(addDays(lastDay, 1), STORE_TIME_ZONE),
})

/** Último día de vigencia de un término que vence en `endsAt` (el día anterior a esa medianoche). */
export const lastDayOf = (endsAt: Date): CalendarDate =>
  calendarDateIn(new Date(endsAt.getTime() - 1), STORE_TIME_ZONE)

/** Activar `months` meses hoy: del 20 de diciembre, el último día es el 20 de enero. */
export const termFrom = (now: Date, months: number): Term =>
  termEndingOn(addMonths(calendarDateIn(now, STORE_TIME_ZONE), months))

/** Renovar un plan vigente: se suman los meses a su último día. */
export const extendTerm = (endsAt: Date, months: number): Term => termEndingOn(addMonths(lastDayOf(endsAt), months))

const dayNumber = (date: CalendarDate): number => Date.UTC(date.year, date.month - 1, date.day) / 86_400_000

/** Días que quedan contando hoy hasta el último día; 0 el último día (nunca negativo). */
export function daysLeft(endsAt: Date, now: Date): number {
  return Math.max(0, dayNumber(lastDayOf(endsAt)) - dayNumber(calendarDateIn(now, STORE_TIME_ZONE)))
}

export type PlanNotice =
  | { kind: 'expiring'; lastDay: string; daysLeft: number }
  | { kind: 'expired'; lastDay: string; planName: string }

export interface NoticeInput {
  now: Date
  /** Suscripción vigente: un plan pagado con término, o `null`. */
  current: { paid: boolean; endsAt: Date | null } | null
  /** El último vencimiento de un plan pagado, si la tienda está en el gratuito. */
  lastExpired: { endsAt: Date; planName: string } | null
}

/** El aviso de la campana (decisión 4): por vencer en 3 días o menos, o vencido hace 7 días o menos. */
export function noticeFor({ now, current, lastExpired }: NoticeInput): PlanNotice | null {
  if (current?.paid && current.endsAt) {
    const left = daysLeft(current.endsAt, now)
    return left <= EXPIRING_NOTICE_DAYS ? { kind: 'expiring', lastDay: isoDate(lastDayOf(current.endsAt)), daysLeft: left } : null
  }
  if (current?.paid === false && lastExpired) {
    const since = dayNumber(calendarDateIn(now, STORE_TIME_ZONE)) - dayNumber(lastDayOf(lastExpired.endsAt))
    if (since >= 1 && since <= EXPIRED_NOTICE_DAYS) {
      return { kind: 'expired', lastDay: isoDate(lastDayOf(lastExpired.endsAt)), planName: lastExpired.planName }
    }
  }
  return null
}

export interface ProductRank {
  id: string
  sold: number
  createdAt: Date
}

/**
 * Al volver al gratuito (decisión 3): siguen publicados los `limit` más vendidos de 30 días (en empate, los
 * más nuevos; luego el id, para que el orden sea estable). Devuelve los que quedan sin publicar.
 */
export function productsToUnpublish(published: ProductRank[], limit: number | null): string[] {
  if (limit === null || published.length <= limit) return []
  return [...published]
    .sort((a, b) => b.sold - a.sold || b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id))
    .slice(limit)
    .map((product) => product.id)
}
