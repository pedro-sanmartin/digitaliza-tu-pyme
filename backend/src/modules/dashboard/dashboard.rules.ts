import { STORE_TIME_ZONE, addDays, calendarDateIn, startOfDay, type CalendarDate } from '../../shared/zoned-time.js'

/** Reglas puras del dashboard (spec 2C-1): ventanas de tiempo en la hora de Chile y la variación. */

export const WEEK_DAYS = 7

/** `AAAA-MM-DD` de una fecha de calendario. */
export const isoDate = (date: CalendarDate): string =>
  `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`

export interface SalesWindows {
  /** Medianoche de hoy en Chile. */
  todayStart: Date
  now: Date
  /** Ayer desde la medianoche hasta la misma hora de hoy (decisión 2). */
  comparisonStart: Date
  comparisonEnd: Date
  /** Medianoche del primer día de los últimos 7 (hoy incluido, decisión 4). */
  weekStart: Date
  /** Los 7 días, del más antiguo a hoy, como `AAAA-MM-DD`. */
  weekDays: string[]
}

export function salesWindows(now: Date, timeZone = STORE_TIME_ZONE): SalesWindows {
  const today = calendarDateIn(now, timeZone)
  const todayStart = startOfDay(today, timeZone)
  const comparisonStart = startOfDay(addDays(today, -1), timeZone)
  const comparisonEnd = new Date(comparisonStart.getTime() + (now.getTime() - todayStart.getTime()))
  const first = addDays(today, -(WEEK_DAYS - 1))
  return {
    todayStart,
    now,
    comparisonStart,
    comparisonEnd,
    weekStart: startOfDay(first, timeZone),
    weekDays: Array.from({ length: WEEK_DAYS }, (_, index) => isoDate(addDays(first, index))),
  }
}

/** Variación porcentual redondeada; `null` si no hay base con qué comparar. */
export function changePercent(current: number, previous: number): number | null {
  if (previous <= 0) return null
  return Math.round(((current - previous) / previous) * 100)
}
