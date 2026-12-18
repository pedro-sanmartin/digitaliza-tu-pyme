/** Zona horaria de las tiendas (MVP solo en Chile): "hoy", reportes y nombres de archivo. */
export const STORE_TIME_ZONE = 'America/Santiago'

/**
 * Fechas en una zona horaria (Chile) sin dependencias: "hoy" y las horas de los pedidos demo se
 * calculan en `America/Santiago`, no en UTC (riesgo de la spec 0E-1).
 */

export interface CalendarDate {
  year: number
  month: number // 1–12
  day: number
}

function partsAt(instant: Date, timeZone: string): Record<string, number> {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const parts: Record<string, number> = {}
  for (const part of formatter.formatToParts(instant)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  }
  return parts
}

/** Fecha de calendario de `instant` en la zona. */
export function calendarDateIn(instant: Date, timeZone: string): CalendarDate {
  const parts = partsAt(instant, timeZone)
  return { year: parts.year ?? 0, month: parts.month ?? 0, day: parts.day ?? 0 }
}

/** Suma días a una fecha de calendario. */
export function addDays(date: CalendarDate, days: number): CalendarDate {
  const utc = new Date(Date.UTC(date.year, date.month - 1, date.day + days))
  return { year: utc.getUTCFullYear(), month: utc.getUTCMonth() + 1, day: utc.getUTCDate() }
}

/** Instante en que la zona marca `date` a las `minutes` minutos desde medianoche (cambios de horario incluidos). */
export function zonedInstant(date: CalendarDate, minutes: number, timeZone: string): Date {
  const wallClock = Date.UTC(date.year, date.month - 1, date.day, 0, minutes)
  let guess = wallClock
  // Dos pasadas bastan: la diferencia entre la hora de pared deseada y la obtenida es el desfase de la zona.
  for (let pass = 0; pass < 2; pass += 1) {
    const parts = partsAt(new Date(guess), timeZone)
    const observed = Date.UTC(parts.year ?? 0, (parts.month ?? 1) - 1, parts.day ?? 1, parts.hour ?? 0, parts.minute ?? 0, parts.second ?? 0)
    guess += wallClock - observed
  }
  return new Date(guess)
}

/** Medianoche de `date` en la zona. */
export const startOfDay = (date: CalendarDate, timeZone: string): Date => zonedInstant(date, 0, timeZone)
