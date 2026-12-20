import { describe, expect, it } from 'vitest'
import { barHeights, donutSegments, labelStep, showsLabel } from './charts'

describe('barHeights: alto de cada barra en % de la mayor', () => {
  it('la mayor llega a 100 y una pequeña se ve (mínimo 4 %)', () => {
    expect(barHeights([{ totalClp: 50 }, { totalClp: 100 }, { totalClp: 1 }, { totalClp: 0 }])).toEqual([50, 100, 4, 0])
  })

  it('sin ventas, todas en 0', () => {
    expect(barHeights([{ totalClp: 0 }, { totalClp: 0 }])).toEqual([0, 0])
    expect(barHeights([])).toEqual([])
  })
})

describe('labelStep y showsLabel: etiquetas que no se enciman', () => {
  it('hasta 12 barras se escriben todas', () => {
    expect(labelStep(7)).toBe(1)
    expect(labelStep(12)).toBe(1)
    expect(Array.from({ length: 12 }, (_, index) => showsLabel(index, 12)).every(Boolean)).toBe(true)
  })

  it('con 30 barras, una de cada 4 y siempre la última', () => {
    expect(labelStep(30)).toBe(4)
    const shown = Array.from({ length: 30 }, (_, index) => index).filter((index) => showsLabel(index, 30))
    expect(shown).toEqual([0, 4, 8, 12, 16, 20, 24, 28, 29])
  })
})

describe('donutSegments: arcos de la dona', () => {
  it('cada arco empieza donde termina el anterior', () => {
    expect(donutSegments([50, 30, 20], 100)).toEqual([
      { length: 50, offset: -0 },
      { length: 30, offset: -50 },
      { length: 20, offset: -80 },
    ])
  })

  it('un porcentaje negativo o en 0 no dibuja arco', () => {
    expect(donutSegments([0, -5, 100], 200).map((segment) => segment.length)).toEqual([0, 0, 200])
  })
})
