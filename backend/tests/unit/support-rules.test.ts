import { describe, expect, it } from 'vitest'
import { isNpsDue, npsBreakdown } from '../../src/modules/support/support.rules.js'

/** Reglas de la encuesta NPS (spec 4D-1, decisión 3). */

const DAY = 86_400_000
const NOW = new Date('2026-12-21T15:00:00Z')
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY)

describe('isNpsDue', () => {
  it('desde los 7 días de la tienda, si nunca respondió', () => {
    expect(isNpsDue(daysAgo(6.9), null, NOW)).toBe(false)
    expect(isNpsDue(daysAgo(7), null, NOW)).toBe(true)
  })

  it('como máximo una vez cada 90 días', () => {
    expect(isNpsDue(daysAgo(400), daysAgo(89), NOW)).toBe(false)
    expect(isNpsDue(daysAgo(400), daysAgo(90), NOW)).toBe(true)
  })
})

describe('npsBreakdown', () => {
  it('promotores 9–10, pasivos 7–8, detractores 0–6 y NPS redondeado', () => {
    expect(npsBreakdown([10, 9, 8, 7, 6, 0])).toEqual({ responses: 6, promoters: 2, passives: 2, detractors: 2, score: 0 })
    expect(npsBreakdown([10, 10, 9])).toMatchObject({ score: 100 })
    expect(npsBreakdown([0, 3])).toMatchObject({ score: -100 })
    expect(npsBreakdown([10, 9, 5])).toMatchObject({ score: 33 })
  })

  it('sin respuestas, sin puntaje', () => {
    expect(npsBreakdown([])).toEqual({ responses: 0, promoters: 0, passives: 0, detractors: 0, score: null })
  })
})
