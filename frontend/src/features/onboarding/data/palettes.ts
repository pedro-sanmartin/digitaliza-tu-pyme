/**
 * Paletas del paso 2 (spec 1B-2, decisión 3). Son DATOS de la tienda (se guardan en `tiendas.color_*` y
 * pintarán su vitrina en 3B-1), no estilos de la app: por eso es el único archivo de `src/features`
 * con colores literales, y `scripts/check-tokens.mjs` lo exceptúa por nombre.
 * El primario lleva texto blanco encima: su contraste con el blanco es ≥ 4,5:1 (prueba unitaria).
 */
export interface Palette {
  id: string
  name: string
  primary: string
  secondary: string
}

/** Los colores de la marca: la vista previa los muestra mientras no se elija otra paleta. */
export const DEFAULT_PALETTE: Palette = { id: 'azul', name: 'Azul confianza', primary: '#1E3A8A', secondary: '#10B981' }

export const PALETTES: readonly Palette[] = [
  DEFAULT_PALETTE,
  { id: 'terracota', name: 'Terracota', primary: '#9A3412', secondary: '#FDBA74' },
  { id: 'bosque', name: 'Bosque', primary: '#166534', secondary: '#FDE68A' },
  { id: 'burdeo', name: 'Burdeo', primary: '#9F1239', secondary: '#FBCFE8' },
  { id: 'lavanda', name: 'Lavanda', primary: '#5B21B6', secondary: '#DDD6FE' },
  { id: 'grafito', name: 'Grafito', primary: '#1F2937', secondary: '#FCD34D' },
]

/** La paleta que coincide con los colores guardados (sin distinguir mayúsculas), si hay una. */
export function paletteOf(primary: string | null, secondary: string | null): Palette | undefined {
  if (!primary || !secondary) return undefined
  return PALETTES.find(
    (palette) =>
      palette.primary.toLowerCase() === primary.toLowerCase() && palette.secondary.toLowerCase() === secondary.toLowerCase(),
  )
}
