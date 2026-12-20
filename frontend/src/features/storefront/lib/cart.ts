import type { StorefrontProduct } from '../api/storefront.api'

/**
 * Pedido en armado de la vitrina (spec 3B-2, decisión 2). Funciones puras: la página guarda el
 * resultado. En el navegador se guardan solo los productos y cantidades, nunca los datos del cliente.
 */

export interface CartItem {
  productId: string
  quantity: number
}

/** Límites del pedido: los de la API (30 líneas) y un máximo por producto razonable para la vitrina. */
export const MAX_CART_LINES = 30
export const MAX_ITEM_QUANTITY = 99
/** El carrito guardado vence a los 7 días. */
export const CART_TTL_MS = 7 * 24 * 60 * 60 * 1000

export const quantityOf = (cart: readonly CartItem[], productId: string): number =>
  cart.find((item) => item.productId === productId)?.quantity ?? 0

/** Suma una unidad (o agrega la línea). Sin cambios si ya está en el máximo o no caben más líneas. */
export function addOne(cart: readonly CartItem[], productId: string): CartItem[] {
  const current = quantityOf(cart, productId)
  if (current === 0) return cart.length >= MAX_CART_LINES ? [...cart] : [...cart, { productId, quantity: 1 }]
  return setQuantity(cart, productId, current + 1)
}

/** Resta una unidad; con 1, quita la línea. */
export function removeOne(cart: readonly CartItem[], productId: string): CartItem[] {
  return setQuantity(cart, productId, quantityOf(cart, productId) - 1)
}

/** Cantidad entre 1 y el máximo; 0 o menos quita la línea. */
export function setQuantity(cart: readonly CartItem[], productId: string, quantity: number): CartItem[] {
  if (quantity <= 0) return removeItem(cart, productId)
  const capped = Math.min(Math.trunc(quantity), MAX_ITEM_QUANTITY)
  return cart.map((item) => (item.productId === productId ? { ...item, quantity: capped } : item))
}

export const removeItem = (cart: readonly CartItem[], productId: string): CartItem[] =>
  cart.filter((item) => item.productId !== productId)

export const cartUnits = (cart: readonly CartItem[]): number => cart.reduce((sum, item) => sum + item.quantity, 0)

export interface CartLine {
  product: StorefrontProduct
  quantity: number
  subtotalClp: number
}

/** Líneas con los precios actuales de la vitrina (RB-07); las que no están en la vitrina se omiten. */
export function cartLines(cart: readonly CartItem[], products: readonly StorefrontProduct[]): CartLine[] {
  const byId = new Map(products.map((product) => [product.id, product]))
  return cart.flatMap((item) => {
    const product = byId.get(item.productId)
    return product ? [{ product, quantity: item.quantity, subtotalClp: product.priceClp * item.quantity }] : []
  })
}

export const linesTotal = (lines: readonly CartLine[]): number => lines.reduce((sum, line) => sum + line.subtotalClp, 0)

/**
 * Cruce con la vitrina actual (decisión 2): lo que ya no existe, se ocultó o se agotó sale del pedido.
 * `removed` trae los nombres de los que se conocen (agotados); los que desaparecieron se cuentan aparte.
 */
export function reconcile(
  cart: readonly CartItem[],
  products: readonly StorefrontProduct[],
): { cart: CartItem[]; removed: string[]; vanished: number } {
  const byId = new Map(products.map((product) => [product.id, product]))
  const kept: CartItem[] = []
  const removed: string[] = []
  let vanished = 0
  for (const item of cart) {
    const product = byId.get(item.productId)
    if (!product) vanished += 1
    else if (!product.available) removed.push(product.name)
    else kept.push(item)
  }
  return { cart: kept, removed, vanished }
}

/** "Quitamos Sopaipillas de tu pedido: ya no está disponible." */
export function removedNotice(removed: readonly string[], vanished: number): string | null {
  const names = [...removed]
  if (vanished > 0) names.push(vanished === 1 ? 'un producto' : `${vanished} productos`)
  if (names.length === 0) return null
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`
  const plural = removed.length + vanished > 1
  return `Quitamos ${list} de tu pedido: ${plural ? 'ya no están disponibles' : 'ya no está disponible'}.`
}

// ---- Guardado en el navegador ----

export type CartStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const cartStorageKey = (slug: string) => `dtp:vitrina:${slug}`

interface StoredCart {
  items: CartItem[]
  savedAt: number
}

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.productId === 'string' &&
    typeof item.quantity === 'number' &&
    Number.isInteger(item.quantity) &&
    item.quantity >= 1 &&
    item.quantity <= MAX_ITEM_QUANTITY
  )
}

/** Carrito guardado de esa tienda; vacío si no hay, venció o está dañado. Nunca lanza. */
export function loadCart(slug: string, storage: CartStorage | null, now: number): CartItem[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(cartStorageKey(slug))
    if (!raw) return []
    const stored = JSON.parse(raw) as Partial<StoredCart>
    if (typeof stored.savedAt !== 'number' || now - stored.savedAt > CART_TTL_MS || !Array.isArray(stored.items)) {
      storage.removeItem(cartStorageKey(slug))
      return []
    }
    const seen = new Set<string>()
    return stored.items.filter(isCartItem).filter((item) => !seen.has(item.productId) && seen.add(item.productId)).slice(0, MAX_CART_LINES)
  } catch {
    return []
  }
}

/** Guarda el carrito (vacío = lo borra). Si el navegador no deja guardar, la vitrina sigue funcionando. */
export function saveCart(slug: string, cart: readonly CartItem[], storage: CartStorage | null, now: number): void {
  if (!storage) return
  try {
    if (cart.length === 0) storage.removeItem(cartStorageKey(slug))
    else storage.setItem(cartStorageKey(slug), JSON.stringify({ items: [...cart], savedAt: now } satisfies StoredCart))
  } catch {
    // Modo privado o sin espacio: el pedido sigue en memoria.
  }
}

/** `localStorage` si el navegador lo permite. */
export function browserStorage(): CartStorage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}
