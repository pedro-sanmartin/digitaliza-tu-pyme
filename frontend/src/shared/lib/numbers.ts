/**
 * Entero escrito "a la chilena": `2.500`, `2500` o `2 500` → 2500. El punto solo vale como separador
 * de miles (grupos de 3 dígitos): `10.5` o `2,5` son decimales y se rechazan, igual que signos o
 * letras (los montos son enteros en CLP, RB-07). Lo usan el onboarding (1B-2) y el catálogo (2A-2).
 */
export function parseWholeNumber(value: string): number | null {
  const trimmed = value.trim().replace(/\s/g, '')
  if (trimmed.includes('.') && !/^\d{1,3}(?:\.\d{3})+$/.test(trimmed)) return null
  const compact = trimmed.replace(/\./g, '')
  if (!/^\d{1,9}$/.test(compact)) return null
  return Number(compact)
}
