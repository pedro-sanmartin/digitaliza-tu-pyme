import { describe, expect, it } from 'vitest'
import { DEFAULT_PALETTE, PALETTES, paletteOf } from './palettes'

/** Luminancia relativa y contraste según WCAG 2.1 (1.4.3). */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contraste con el blanco (luminancia 1), el color del texto sobre el primario. */
const contrastWithWhite = (color: string): number => 1.05 / (luminance(color) + 0.05)

const byId = (id: string) => {
  const palette = PALETTES.find((candidate) => candidate.id === id)
  if (!palette) throw new Error(`No existe la paleta ${id}`)
  return palette
}

describe('paletas del paso 2 (decisión 3)', () => {
  it('son 6, con ids únicos y colores #RRGGBB (los que acepta la API)', () => {
    expect(PALETTES).toHaveLength(6)
    expect(new Set(PALETTES.map((palette) => palette.id)).size).toBe(6)
    for (const palette of PALETTES) {
      expect(palette.primary).toMatch(/^#[0-9A-F]{6}$/)
      expect(palette.secondary).toMatch(/^#[0-9A-F]{6}$/)
    }
  })

  it.each(PALETTES.map((palette) => [palette.name, palette.primary]))(
    '%s: el primario tiene contraste ≥ 4,5:1 con el texto blanco',
    (_name, primary) => {
      expect(contrastWithWhite(primary)).toBeGreaterThanOrEqual(4.5)
    },
  )

  it('la paleta por defecto son los colores de la marca', () => {
    expect(PALETTES[0]).toBe(DEFAULT_PALETTE)
  })

  it('paletteOf reconoce los colores guardados sin distinguir mayúsculas', () => {
    const terracota = byId('terracota')
    expect(paletteOf(terracota.primary.toLowerCase(), terracota.secondary.toLowerCase())?.id).toBe('terracota')
    expect(paletteOf(terracota.primary, null)).toBeUndefined()
    // Colores de dos paletas distintas no forman ninguna.
    expect(paletteOf(terracota.primary, DEFAULT_PALETTE.secondary)).toBeUndefined()
  })
})
