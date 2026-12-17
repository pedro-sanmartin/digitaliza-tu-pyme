const clpFormatter = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' })
const numberFormatter = new Intl.NumberFormat('es-CL')

/**
 * Formatea un monto en pesos chilenos (RB-07): `formatCLP(1500)` → `$1.500`.
 * Los montos son enteros; un valor no finito es un error de programación.
 */
export function formatCLP(amount: number): string {
  if (!Number.isFinite(amount)) {
    throw new RangeError(`formatCLP: monto inválido (${String(amount)})`)
  }
  return clpFormatter.format(amount)
}

/** Formatea un número con separador de miles es-CL: `formatNumber(1234)` → `1.234`. */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`formatNumber: valor inválido (${String(value)})`)
  }
  return numberFormatter.format(value)
}
