/** Generador pseudoaleatorio con semilla (mulberry32): la demo es la misma en cada corrida. */
export type Random = () => number

export function seededRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** Entero entre `min` y `max`, ambos incluidos. */
export const randomInt = (random: Random, min: number, max: number): number => min + Math.floor(random() * (max - min + 1))

/** Elige según pesos (no necesitan sumar 1). */
export function weightedPick<T>(random: Random, options: readonly (readonly [T, number])[]): T {
  const total = options.reduce((sum, [, weight]) => sum + weight, 0)
  let roll = random() * total
  for (const [value, weight] of options) {
    roll -= weight
    if (roll < 0) return value
  }
  const last = options[options.length - 1]
  if (!last) throw new Error('weightedPick sin opciones')
  return last[0]
}
