import { describe, expect, it } from 'vitest'
import { changePercent, salesWindows } from '../../src/modules/dashboard/dashboard.rules.js'

describe('dashboard: ventanas de tiempo en la hora de Chile (spec 2C-1)', () => {
  it('a las 23:30 de Chile, hoy empieza a la medianoche de Chile y ayer se compara hasta las 23:30', () => {
    const now = new Date('2026-12-19T02:30:00Z') // 18-12 23:30 en Santiago (verano, UTC−3)
    const windows = salesWindows(now)
    expect(windows.todayStart.toISOString()).toBe('2026-12-18T03:00:00.000Z')
    expect(windows.comparisonStart.toISOString()).toBe('2026-12-17T03:00:00.000Z')
    expect(windows.comparisonEnd.toISOString()).toBe('2026-12-18T02:30:00.000Z')
    expect(windows.weekStart.toISOString()).toBe('2026-12-12T03:00:00.000Z')
    expect(windows.weekDays).toEqual([
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
    ])
  })

  it('los 7 días cruzan el cambio de mes y de año', () => {
    expect(salesWindows(new Date('2026-12-03T15:00:00Z')).weekDays).toEqual([
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ])
    expect(salesWindows(new Date('2027-01-02T15:00:00Z')).weekDays[0]).toBe('2026-12-27')
  })

  it('en invierno (UTC−4) la medianoche de Chile son las 04:00 UTC', () => {
    expect(salesWindows(new Date('2026-07-15T16:00:00Z')).todayStart.toISOString()).toBe('2026-07-15T04:00:00.000Z')
  })
})

describe('dashboard: variación contra ayer', () => {
  it('redondea al entero más cercano, hacia arriba y hacia abajo', () => {
    expect(changePercent(112_000, 100_000)).toBe(12)
    expect(changePercent(90_000, 100_000)).toBe(-10)
    expect(changePercent(10_005, 10_000)).toBe(0)
    expect(changePercent(0, 50_000)).toBe(-100)
  })

  it('sin ventas ayer a esta hora no hay con qué comparar', () => {
    expect(changePercent(30_000, 0)).toBeNull()
    expect(changePercent(0, 0)).toBeNull()
  })
})
