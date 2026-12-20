/**
 * Días de calendario `AAAA-MM-DD` de Chile en palabras (Inicio, spec 2C-1; Reportes, spec 3C-2).
 * Se leen en UTC para no correrlos de día por la zona horaria del navegador.
 */

const SHORT_DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const
const LONG_DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
export const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
] as const

export interface DayParts {
  year: number
  month: number // 1–12
  day: number
  weekday: number // 0 = domingo
}

export function dayParts(date: string): DayParts {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number)
  return { year, month, day, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() }
}

const monthName = (month: number): string => MONTHS[month - 1] ?? ''

/** "dic" */
export const shortMonth = (month: number): string => monthName(month).slice(0, 3)

/** "Lun" */
export const shortDay = (date: string): string => SHORT_DAYS[dayParts(date).weekday] ?? ''

/** "lunes 14 de diciembre" */
export function longDay(date: string): string {
  const { weekday, day, month } = dayParts(date)
  return `${LONG_DAYS[weekday] ?? ''} ${day} de ${monthName(month)}`
}

/** "14 de diciembre de 2026" */
export function fullDate(date: string): string {
  const { day, month, year } = dayParts(date)
  return `${day} de ${monthName(month)} de ${year}`
}

/**
 * Un rango en palabras, sin repetir lo que comparten las dos fechas:
 * "El 14 de diciembre de 2026", "Del 14 al 20 de diciembre de 2026",
 * "Del 25 de noviembre al 4 de diciembre de 2026", "Del 28 de diciembre de 2025 al 3 de enero de 2026".
 */
export function rangeText(from: string, to: string): string {
  if (from === to) return `El ${fullDate(from)}`
  const a = dayParts(from)
  const b = dayParts(to)
  if (a.year !== b.year) return `Del ${fullDate(from)} al ${fullDate(to)}`
  if (a.month !== b.month) return `Del ${a.day} de ${monthName(a.month)} al ${fullDate(to)}`
  return `Del ${a.day} al ${fullDate(to)}`
}
