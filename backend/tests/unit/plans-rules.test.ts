import { describe, expect, it } from 'vitest'
import {
  addMonths,
  daysLeft,
  extendTerm,
  isoDate,
  lastDayOf,
  noticeFor,
  productsToUnpublish,
  termFrom,
} from '../../src/modules/plans/plans.rules.js'

/** Spec 4A-1: vigencia de mes calendario en la hora de Chile, avisos y productos al volver al gratuito. */

describe('addMonths: mes calendario', () => {
  it('mismo día del mes siguiente, cruzando el año', () => {
    expect(addMonths({ year: 2026, month: 12, day: 20 }, 1)).toEqual({ year: 2027, month: 1, day: 20 })
    expect(addMonths({ year: 2026, month: 3, day: 15 }, 12)).toEqual({ year: 2027, month: 3, day: 15 })
  })

  it('si el día no existe, el último del mes (febrero común y bisiesto)', () => {
    expect(addMonths({ year: 2027, month: 1, day: 31 }, 1)).toEqual({ year: 2027, month: 2, day: 28 })
    expect(addMonths({ year: 2028, month: 1, day: 31 }, 1)).toEqual({ year: 2028, month: 2, day: 29 })
    expect(addMonths({ year: 2026, month: 8, day: 31 }, 1)).toEqual({ year: 2026, month: 9, day: 30 })
  })
})

describe('termFrom: vence a la medianoche de Chile al terminar el último día', () => {
  it('activado el 20 de diciembre (verano, UTC−3): último día el 20 de enero; vence el 21 a las 00:00 de Chile', () => {
    const term = termFrom(new Date('2026-12-20T15:00:00Z'), 1)
    expect(isoDate(term.lastDay)).toBe('2027-01-20')
    expect(term.endsAt.toISOString()).toBe('2027-01-21T03:00:00.000Z')
  })

  it('usa el día de Chile, no el de UTC (23:30 del 31 de enero en Chile = 1 de febrero en UTC)', () => {
    const term = termFrom(new Date('2027-02-01T02:30:00Z'), 1)
    expect(isoDate(term.lastDay)).toBe('2027-02-28')
  })

  it('con el horario de invierno (UTC−4) la medianoche cae a las 04:00 UTC', () => {
    const term = termFrom(new Date('2027-05-10T15:00:00Z'), 1)
    expect(isoDate(term.lastDay)).toBe('2027-06-10')
    expect(term.endsAt.toISOString()).toBe('2027-06-11T04:00:00.000Z')
  })

  it('el último día se recupera desde el término', () => {
    expect(isoDate(lastDayOf(new Date('2027-01-21T03:00:00Z')))).toBe('2027-01-20')
  })
})

describe('extendTerm: renovar suma los meses al último día', () => {
  it('del 20 de enero pasa al 20 de marzo con 2 meses', () => {
    const term = extendTerm(new Date('2027-01-21T03:00:00Z'), 2)
    expect(isoDate(term.lastDay)).toBe('2027-03-20')
  })
})

describe('daysLeft', () => {
  const endsAt = new Date('2027-01-21T03:00:00Z') // último día: 20 de enero

  it('cuenta los días de Chile hasta el último día; 0 el último día', () => {
    expect(daysLeft(endsAt, new Date('2027-01-17T15:00:00Z'))).toBe(3)
    expect(daysLeft(endsAt, new Date('2027-01-20T15:00:00Z'))).toBe(0)
    // 23:30 del 20 en Chile (02:30 UTC del 21): todavía es el último día.
    expect(daysLeft(endsAt, new Date('2027-01-21T02:30:00Z'))).toBe(0)
  })

  it('nunca es negativo', () => {
    expect(daysLeft(endsAt, new Date('2027-02-01T15:00:00Z'))).toBe(0)
  })
})

describe('noticeFor: los avisos de la campana (decisión 4)', () => {
  const endsAt = new Date('2027-01-21T03:00:00Z') // último día: 20 de enero
  const at = (iso: string) => new Date(iso)

  it('por vencer desde 3 días antes', () => {
    expect(noticeFor({ now: at('2027-01-16T15:00:00Z'), current: { paid: true, endsAt }, lastExpired: null })).toBeNull()
    expect(noticeFor({ now: at('2027-01-17T15:00:00Z'), current: { paid: true, endsAt }, lastExpired: null })).toEqual({
      kind: 'expiring',
      lastDay: '2027-01-20',
      daysLeft: 3,
    })
  })

  it('un plan pagado sin término no avisa', () => {
    expect(noticeFor({ now: at('2027-01-17T15:00:00Z'), current: { paid: true, endsAt: null }, lastExpired: null })).toBeNull()
  })

  it('vencido: desde el día siguiente al último y por 7 días, solo si la tienda está en el gratuito', () => {
    const lastExpired = { endsAt, planName: 'Plan Emprendedor' }
    const free = { paid: false, endsAt: null }
    expect(noticeFor({ now: at('2027-01-21T15:00:00Z'), current: free, lastExpired })).toEqual({
      kind: 'expired',
      lastDay: '2027-01-20',
      planName: 'Plan Emprendedor',
    })
    expect(noticeFor({ now: at('2027-01-27T15:00:00Z'), current: free, lastExpired })?.kind).toBe('expired')
    expect(noticeFor({ now: at('2027-01-28T15:00:00Z'), current: free, lastExpired })).toBeNull()
    expect(noticeFor({ now: at('2027-01-21T15:00:00Z'), current: free, lastExpired: null })).toBeNull()
  })
})

describe('productsToUnpublish (decisión 3)', () => {
  const product = (id: string, sold: number, created: string) => ({ id, sold, createdAt: new Date(created) })

  it('con el límite o menos, no despublica nada; sin límite, tampoco', () => {
    expect(productsToUnpublish([product('a', 0, '2026-01-01')], 1)).toEqual([])
    expect(productsToUnpublish([product('a', 0, '2026-01-01'), product('b', 0, '2026-01-02')], null)).toEqual([])
  })

  it('quedan los más vendidos; en empate, los más nuevos', () => {
    const published = [
      product('viejo-sin-ventas', 0, '2026-01-01'),
      product('nuevo-sin-ventas', 0, '2026-06-01'),
      product('estrella', 50, '2026-01-01'),
      product('medio', 5, '2026-03-01'),
    ]
    expect(productsToUnpublish(published, 3)).toEqual(['viejo-sin-ventas'])
    expect(productsToUnpublish(published, 2)).toEqual(['nuevo-sin-ventas', 'viejo-sin-ventas'])
  })
})
