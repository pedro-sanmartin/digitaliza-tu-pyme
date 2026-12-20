/** Cálculos de los gráficos propios (D-13): barras del Inicio y de Reportes, y la dona de canales. */

/** Alto de cada barra en % de la mayor; una barra con valor se ve aunque sea pequeña (mínimo 4 %). */
export function barHeights(values: { totalClp: number }[]): number[] {
  const max = Math.max(0, ...values.map((value) => value.totalClp))
  if (max === 0) return values.map(() => 0)
  return values.map((value) => (value.totalClp > 0 ? Math.max(4, Math.round((value.totalClp / max) * 100)) : 0))
}

/**
 * Con muchas barras, cada cuántas se escribe la etiqueta para que no se encimen: todas hasta 12;
 * si no, una de cada `ceil(n / 8)` (la última siempre se escribe).
 */
export function labelStep(count: number): number {
  return count <= 12 ? 1 : Math.ceil(count / 8)
}

export const showsLabel = (index: number, count: number): boolean =>
  index === count - 1 || index % labelStep(count) === 0

export interface DonutSegment {
  /** Largo del arco y desplazamiento, en unidades del perímetro (`stroke-dasharray`). */
  length: number
  offset: number
}

/**
 * Arcos de una dona de perímetro `circumference` a partir de porcentajes que suman 100 (o 0):
 * cada arco empieza donde termina el anterior.
 */
export function donutSegments(percents: number[], circumference: number): DonutSegment[] {
  let start = 0
  return percents.map((percent) => {
    const length = (Math.max(0, percent) / 100) * circumference
    const segment = { length, offset: -start }
    start += length
    return segment
  })
}
