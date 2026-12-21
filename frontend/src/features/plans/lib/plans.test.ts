import { describe, expect, it } from 'vitest'
import type { Plan } from '../api/plans.api'
import { advancedPlanOf, dayAndMonth, noticeText, planFeatures, priceLabel, validityText } from './plans'

const FREE: Plan = { code: 'gratuito', name: 'Plan Gratuito', monthlyPriceClp: 0, productLimit: 100, advancedReports: false }
const ADVANCED: Plan = { code: 'emprendedor', name: 'Plan Emprendedor', monthlyPriceClp: 9990, productLimit: null, advancedReports: true }

describe('precio y beneficios desde la API (decisión 5)', () => {
  it('precio', () => {
    expect(priceLabel(FREE)).toBe('Gratis')
    expect(priceLabel(ADVANCED)).toBe('$9.990 al mes')
  })

  it('beneficios según los límites del plan', () => {
    expect(planFeatures(FREE)[0]).toBe('Hasta 100 productos en tu catálogo')
    expect(planFeatures(FREE)).toContain('Reportes de tus ventas de los últimos 7 días')
    expect(planFeatures(ADVANCED)[0]).toBe('Productos sin límite')
    expect(planFeatures(ADVANCED)).toContain('Descarga de tus ventas en Excel')
  })

  it('encuentra el Plan Emprendedor', () => {
    expect(advancedPlanOf([FREE, ADVANCED])).toBe(ADVANCED)
    expect(advancedPlanOf(undefined)).toBeUndefined()
  })
})

describe('vigencia', () => {
  const base = { status: 'activa' as const, startsAt: '2026-12-20T15:00:00.000Z', endsAt: '2027-01-21T03:00:00.000Z' }

  it('con término: fecha y días que quedan', () => {
    expect(validityText({ ...base, lastDay: '2027-01-20', daysLeft: 31 })).toBe('Vigente hasta el 20 de enero de 2027 · quedan 31 días')
    expect(validityText({ ...base, lastDay: '2027-01-20', daysLeft: 1 })).toBe('Vigente hasta el 20 de enero de 2027 · queda 1 día')
    expect(validityText({ ...base, lastDay: '2027-01-20', daysLeft: 0 })).toBe('Vigente hasta el 20 de enero de 2027 · vence hoy')
  })

  it('sin término', () => {
    expect(validityText({ ...base, endsAt: null, lastDay: null, daysLeft: null })).toBe('Sin fecha de término')
  })
})

describe('avisos (decisión 4)', () => {
  it('por vencer', () => {
    expect(dayAndMonth('2027-01-20')).toBe('20 de enero')
    expect(noticeText({ kind: 'expiring', lastDay: '2027-01-20', daysLeft: 2 }, ADVANCED)).toBe(
      'Tu Plan Emprendedor vence en 2 días (20 de enero)',
    )
    expect(noticeText({ kind: 'expiring', lastDay: '2027-01-20', daysLeft: 1 }, ADVANCED)).toBe(
      'Tu Plan Emprendedor vence mañana (20 de enero)',
    )
    expect(noticeText({ kind: 'expiring', lastDay: '2027-01-20', daysLeft: 0 }, ADVANCED)).toBe('Tu Plan Emprendedor vence hoy')
  })

  it('vencido', () => {
    expect(noticeText({ kind: 'expired', lastDay: '2027-01-20', planName: 'Plan Emprendedor' }, FREE)).toBe(
      'Tu Plan Emprendedor venció el 20 de enero: volviste al Plan Gratuito',
    )
  })
})
