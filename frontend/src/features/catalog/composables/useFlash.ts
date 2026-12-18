import { ref } from 'vue'

/**
 * Aviso de una sola vez entre pantallas (spec 2A-2): el formulario lo deja ("Producto guardado") y la
 * lista lo muestra y lo consume al montarse.
 */
const pending = ref<string | null>(null)

export function setFlash(message: string): void {
  pending.value = message
}

export function takeFlash(): string | null {
  const message = pending.value
  pending.value = null
  return message
}
