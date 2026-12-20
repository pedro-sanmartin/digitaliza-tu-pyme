/**
 * Aviso de una sola vez entre pantallas (spec 3A-2, alcance 5): "Nuevo pedido" lo deja ("Pedido
 * <código> creado") y la lista lo muestra y lo consume al montarse.
 */
let pending: string | null = null

export function setOrderFlash(message: string): void {
  pending = message
}

export function takeOrderFlash(): string | null {
  const message = pending
  pending = null
  return message
}
