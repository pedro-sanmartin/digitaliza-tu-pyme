import { describe, expect, it } from 'vitest'
import type { StorefrontProduct } from '../api/storefront.api'
import {
  addOne,
  CART_TTL_MS,
  cartLines,
  cartStorageKey,
  cartUnits,
  linesTotal,
  loadCart,
  MAX_CART_LINES,
  MAX_ITEM_QUANTITY,
  reconcile,
  removedNotice,
  removeItem,
  removeOne,
  saveCart,
  setQuantity,
  type CartStorage,
} from './cart'

/** Spec 3B-2, alcance 4 y decisión 2: carrito de la vitrina. */

const product = (id: string, overrides: Partial<StorefrontProduct> = {}): StorefrontProduct => ({
  id,
  name: id,
  description: null,
  priceClp: 1000,
  imageUrl: null,
  categoryId: null,
  available: true,
  ...overrides,
})

function memoryStorage(): CartStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

describe('cambios del carrito', () => {
  it('agrega, suma, resta y quita líneas', () => {
    let cart = addOne([], 'hallulla')
    cart = addOne(cart, 'hallulla')
    cart = addOne(cart, 'marraqueta')
    expect(cart).toEqual([
      { productId: 'hallulla', quantity: 2 },
      { productId: 'marraqueta', quantity: 1 },
    ])
    expect(cartUnits(cart)).toBe(3)
    expect(removeOne(cart, 'marraqueta')).toEqual([{ productId: 'hallulla', quantity: 2 }])
    expect(removeItem(cart, 'hallulla')).toEqual([{ productId: 'marraqueta', quantity: 1 }])
  })

  it('respeta el máximo por producto y el de líneas', () => {
    const full = setQuantity([{ productId: 'a', quantity: 1 }], 'a', 500)
    expect(full).toEqual([{ productId: 'a', quantity: MAX_ITEM_QUANTITY }])
    expect(addOne(full, 'a')).toEqual(full)
    const many = Array.from({ length: MAX_CART_LINES }, (_, index) => ({ productId: `p${index}`, quantity: 1 }))
    expect(addOne(many, 'otro')).toHaveLength(MAX_CART_LINES)
  })

  it('las líneas usan los precios actuales y omiten lo que ya no está', () => {
    const lines = cartLines(
      [
        { productId: 'a', quantity: 2 },
        { productId: 'b', quantity: 1 },
      ],
      [product('a', { priceClp: 1200 })],
    )
    expect(lines.map((line) => [line.product.id, line.subtotalClp])).toEqual([['a', 2400]])
    expect(linesTotal(lines)).toBe(2400)
  })
})

describe('cruce con la vitrina (decisión 2)', () => {
  it('quita los agotados y los que desaparecieron, y lo avisa', () => {
    const result = reconcile(
      [
        { productId: 'a', quantity: 1 },
        { productId: 'sopaipillas', quantity: 2 },
        { productId: 'oculto', quantity: 1 },
      ],
      [product('a'), product('sopaipillas', { name: 'Sopaipillas', available: false })],
    )
    expect(result).toEqual({ cart: [{ productId: 'a', quantity: 1 }], removed: ['Sopaipillas'], vanished: 1 })
    expect(removedNotice(['Sopaipillas'], 0)).toBe('Quitamos Sopaipillas de tu pedido: ya no está disponible.')
    expect(removedNotice(['Sopaipillas'], 1)).toBe('Quitamos Sopaipillas y un producto de tu pedido: ya no están disponibles.')
    expect(removedNotice([], 2)).toBe('Quitamos 2 productos de tu pedido: ya no están disponibles.')
    expect(removedNotice([], 0)).toBeNull()
  })
})

describe('guardado en el navegador', () => {
  const NOW = 1_800_000_000_000

  it('guarda por tienda, recupera y borra al vaciar', () => {
    const storage = memoryStorage()
    saveCart('panaderia', [{ productId: 'a', quantity: 2 }], storage, NOW)
    expect(JSON.parse(storage.data.get(cartStorageKey('panaderia')) ?? '')).toEqual({
      items: [{ productId: 'a', quantity: 2 }],
      savedAt: NOW,
    })
    expect(loadCart('panaderia', storage, NOW + 1000)).toEqual([{ productId: 'a', quantity: 2 }])
    expect(loadCart('otra-tienda', storage, NOW)).toEqual([])
    saveCart('panaderia', [], storage, NOW)
    expect(storage.data.size).toBe(0)
  })

  it('vence a los 7 días y descarta lo dañado o inválido', () => {
    const storage = memoryStorage()
    saveCart('panaderia', [{ productId: 'a', quantity: 2 }], storage, NOW)
    expect(loadCart('panaderia', storage, NOW + CART_TTL_MS + 1)).toEqual([])
    expect(storage.data.size).toBe(0)

    storage.setItem(cartStorageKey('x'), '{no es json')
    expect(loadCart('x', storage, NOW)).toEqual([])
    storage.setItem(
      cartStorageKey('y'),
      JSON.stringify({
        savedAt: NOW,
        items: [
          { productId: 'a', quantity: 1 },
          { productId: 'a', quantity: 3 },
          { productId: 'b', quantity: 0 },
          { productId: 'c', quantity: 1.5 },
          { productId: 'd' },
        ],
      }),
    )
    expect(loadCart('y', storage, NOW)).toEqual([{ productId: 'a', quantity: 1 }])
  })

  it('sin almacenamiento, o si falla, la vitrina sigue funcionando', () => {
    expect(loadCart('x', null, NOW)).toEqual([])
    const broken: CartStorage = {
      getItem: () => {
        throw new Error('bloqueado')
      },
      setItem: () => {
        throw new Error('lleno')
      },
      removeItem: () => {},
    }
    expect(loadCart('x', broken, NOW)).toEqual([])
    expect(() => saveCart('x', [{ productId: 'a', quantity: 1 }], broken, NOW)).not.toThrow()
  })
})
