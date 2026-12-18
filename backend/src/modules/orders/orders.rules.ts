import type { OrderStatus, TargetStatus } from './orders.schemas.js'

/** Reglas puras de los pedidos (spec 3A-1): transiciones de RB-04, código correlativo y mensajes de stock. */

/** RB-04: a dónde puede pasar cada estado. Despachado y entregado ya no se cancelan. */
const TRANSITIONS: Record<OrderStatus, readonly TargetStatus[]> = {
  nuevo: ['en_preparacion', 'cancelado'],
  en_preparacion: ['despachado', 'cancelado'],
  despachado: ['entregado'],
  entregado: [],
  cancelado: [],
}

export const transitionsFrom = (status: OrderStatus): TargetStatus[] => [...TRANSITIONS[status]]

export const canTransition = (from: OrderStatus, to: TargetStatus): boolean => TRANSITIONS[from].includes(to)

const STATUS_LABELS: Record<OrderStatus, string> = {
  nuevo: 'nuevo',
  en_preparacion: 'en preparación',
  despachado: 'despachado',
  entregado: 'entregado',
  cancelado: 'cancelado',
}

const ACTIONS: Record<TargetStatus, string> = {
  en_preparacion: 'aceptar',
  despachado: 'despachar',
  entregado: 'marcar como entregado',
  cancelado: 'cancelar',
}

/** "Este pedido está entregado: ya no se puede cancelar." */
export function transitionError(from: OrderStatus, to: TargetStatus): string {
  if (from === to) return `Este pedido ya está ${STATUS_LABELS[from]}.`
  return `Este pedido está ${STATUS_LABELS[from]}: no se puede ${ACTIONS[to]}.`
}

/** Acción de auditoría de cada transición. */
export const AUDIT_ACTIONS: Record<TargetStatus, string> = {
  en_preparacion: 'order.accept',
  despachado: 'order.dispatch',
  entregado: 'order.deliver',
  cancelado: 'order.cancel',
}

export const CODE_DIGITS = 4

/** Número del código ("#0292" → 292); `null` si el código no sigue el formato. */
export function codeNumber(code: string): number | null {
  const match = /^#(\d+)$/.exec(code)
  return match?.[1] ? Number(match[1]) : null
}

/** Siguiente código correlativo de la tienda (decisión 4): `#0293` después de `#0292`, al menos 4 dígitos. */
export const nextOrderCode = (lastNumber: number): string => `#${String(lastNumber + 1).padStart(CODE_DIGITS, '0')}`

const units = (count: number): string => `${count.toLocaleString('es-CL')} ${count === 1 ? 'unidad' : 'unidades'}`

/** "Solo quedan 1 unidad de Marraqueta; el pedido lleva 2." (D-21). */
export function shortageMessage(name: string, available: number, requested: number): string {
  if (available === 0) return `${name} está agotado; el pedido lleva ${requested.toLocaleString('es-CL')}.`
  return `Solo ${available === 1 ? 'queda' : 'quedan'} ${units(available)} de ${name}; el pedido lleva ${requested.toLocaleString('es-CL')}.`
}

/** Movimiento de salida al despachar: "Pedido #0292". */
export const dispatchReason = (orderCode: string): string => `Pedido ${orderCode}`
