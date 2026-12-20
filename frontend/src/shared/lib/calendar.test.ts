import { describe, expect, it } from 'vitest'
import { dayParts, fullDate, longDay, rangeText, shortDay, shortMonth } from './calendar'

describe('calendar: días de Chile en palabras', () => {
  it('lee el día sin correrlo por la zona horaria', () => {
    expect(dayParts('2026-12-14')).toEqual({ year: 2026, month: 12, day: 14, weekday: 1 })
    expect(shortDay('2026-12-20')).toBe('Dom')
    expect(longDay('2026-12-14')).toBe('lunes 14 de diciembre')
    expect(fullDate('2027-01-03')).toBe('3 de enero de 2027')
    expect(shortMonth(9)).toBe('sep')
  })
})

describe('rangeText: un rango sin repetir lo que comparten las fechas', () => {
  it('un solo día', () => {
    expect(rangeText('2026-12-14', '2026-12-14')).toBe('El 14 de diciembre de 2026')
  })

  it('el mismo mes', () => {
    expect(rangeText('2026-12-14', '2026-12-20')).toBe('Del 14 al 20 de diciembre de 2026')
  })

  it('meses distintos del mismo año', () => {
    expect(rangeText('2026-11-25', '2026-12-04')).toBe('Del 25 de noviembre al 4 de diciembre de 2026')
  })

  it('años distintos', () => {
    expect(rangeText('2025-12-28', '2026-01-03')).toBe('Del 28 de diciembre de 2025 al 3 de enero de 2026')
  })
})
