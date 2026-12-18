import { describe, expect, it } from 'vitest'
import {
  canTransition,
  codeNumber,
  dispatchReason,
  nextOrderCode,
  shortageMessage,
  transitionError,
  transitionsFrom,
} from '../../src/modules/orders/orders.rules.js'
import { CreateOrderBodySchema, ListOrdersQuerySchema, StatusBodySchema } from '../../src/modules/orders/orders.schemas.js'

const PRODUCT = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'

const messages = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`)

describe('RB-04: transiciones del pedido', () => {
  it('nuevo → aceptar o cancelar; en preparación → despachar o cancelar; despachado → entregar', () => {
    expect(transitionsFrom('nuevo')).toEqual(['en_preparacion', 'cancelado'])
    expect(transitionsFrom('en_preparacion')).toEqual(['despachado', 'cancelado'])
    expect(transitionsFrom('despachado')).toEqual(['entregado'])
    expect(transitionsFrom('entregado')).toEqual([])
    expect(transitionsFrom('cancelado')).toEqual([])
  })

  it('no se salta pasos ni se cancela lo despachado', () => {
    expect(canTransition('nuevo', 'despachado')).toBe(false)
    expect(canTransition('nuevo', 'entregado')).toBe(false)
    expect(canTransition('despachado', 'cancelado')).toBe(false)
    expect(canTransition('cancelado', 'en_preparacion')).toBe(false)
    expect(canTransition('en_preparacion', 'despachado')).toBe(true)
  })

  it('el mensaje dice el estado actual y lo que no se puede hacer', () => {
    expect(transitionError('despachado', 'cancelado')).toBe('Este pedido está despachado: no se puede cancelar.')
    expect(transitionError('en_preparacion', 'en_preparacion')).toBe('Este pedido ya está en preparación.')
    expect(transitionError('nuevo', 'entregado')).toBe('Este pedido está nuevo: no se puede marcar como entregado.')
  })
})

describe('código correlativo (decisión 4)', () => {
  it('sigue al último con al menos 4 dígitos', () => {
    expect(nextOrderCode(0)).toBe('#0001')
    expect(nextOrderCode(292)).toBe('#0293')
    expect(nextOrderCode(9999)).toBe('#10000')
  })

  it('lee el número de un código y descarta los que no siguen el formato', () => {
    expect(codeNumber('#0292')).toBe(292)
    expect(codeNumber('#10000')).toBe(10000)
    expect(codeNumber('PED-1')).toBeNull()
    expect(codeNumber('#')).toBeNull()
  })
})

describe('mensajes de stock (D-21)', () => {
  it('nombra el producto, lo que queda y lo que lleva el pedido', () => {
    expect(shortageMessage('Marraqueta', 1, 2)).toBe('Solo queda 1 unidad de Marraqueta; el pedido lleva 2.')
    expect(shortageMessage('Hallulla', 3, 10)).toBe('Solo quedan 3 unidades de Hallulla; el pedido lleva 10.')
    expect(shortageMessage('Sopaipillas', 0, 1_200)).toBe('Sopaipillas está agotado; el pedido lleva 1.200.')
    expect(dispatchReason('#0292')).toBe('Pedido #0292')
  })
})

describe('validación de los cuerpos', () => {
  it('pedido manual: normaliza el teléfono, el correo y los textos vacíos', () => {
    const body = CreateOrderBodySchema.parse({
      customerName: '  Juan Pérez ',
      customerPhone: '+56 9 8765 4321',
      customerEmail: ' Juan@Correo.CL ',
      channel: 'whatsapp',
      items: [{ productId: PRODUCT, quantity: 2 }],
    })
    expect(body).toEqual({
      customerName: 'Juan Pérez',
      customerPhone: '+56987654321',
      customerEmail: 'juan@correo.cl',
      channel: 'whatsapp',
      items: [{ productId: PRODUCT, quantity: 2 }],
    })
    const optional = CreateOrderBodySchema.parse({
      customerName: 'Ana',
      customerPhone: '',
      customerEmail: '',
      channel: 'tienda_fisica',
      items: [{ productId: PRODUCT, quantity: 1 }],
    })
    expect(optional.customerPhone).toBeNull()
    expect(optional.customerEmail).toBeNull()
  })

  it('pedido manual: rechaza el canal web, líneas repetidas, cantidades no enteras y datos inválidos', () => {
    const result = CreateOrderBodySchema.safeParse({
      customerName: 'A',
      customerPhone: '2 2345 6789',
      customerEmail: 'no-es-correo',
      channel: 'web',
      items: [
        { productId: PRODUCT, quantity: 1.5 },
        { productId: PRODUCT, quantity: 0 },
        { productId: OTHER, quantity: 1, price: 10 },
      ],
    })
    expect(messages(result)).toEqual(
      expect.arrayContaining([
        'customerName: Ingresa el nombre del cliente.',
        'customerPhone: Ingresa un celular chileno de 9 dígitos que empiece con 9.',
        'customerEmail: Ingresa un correo válido.',
        'channel: Indica si el pedido llegó por WhatsApp o en la tienda física.',
        'items.0.quantity: Ingresa la cantidad como número entero.',
        'items.1.quantity: La cantidad debe ser al menos 1.',
        expect.stringMatching(/^items\.2: /),
      ]),
    )
    expect(messages(CreateOrderBodySchema.safeParse({ customerName: 'Ana', channel: 'whatsapp', items: [] }))).toEqual([
      'items: Agrega al menos un producto.',
    ])
    const repeated = CreateOrderBodySchema.safeParse({
      customerName: 'Ana',
      channel: 'whatsapp',
      items: [
        { productId: PRODUCT, quantity: 1 },
        { productId: PRODUCT, quantity: 2 },
      ],
    })
    expect(messages(repeated)).toEqual(['items.1.productId: Este producto ya está en el pedido.'])
  })

  it('cambio de estado: el motivo solo al cancelar, hasta 160 caracteres', () => {
    expect(StatusBodySchema.parse({ status: 'cancelado', reason: ' No lo retiró ' })).toEqual({
      status: 'cancelado',
      reason: 'No lo retiró',
    })
    expect(StatusBodySchema.parse({ status: 'despachado' })).toEqual({ status: 'despachado', reason: null })
    expect(messages(StatusBodySchema.safeParse({ status: 'despachado', reason: 'Apurado' }))).toEqual([
      'reason: El motivo solo se indica al cancelar.',
    ])
    expect(messages(StatusBodySchema.safeParse({ status: 'nuevo' }))).toEqual(['status: Estado no válido.'])
    expect(messages(StatusBodySchema.safeParse({ status: 'cancelado', reason: 'x'.repeat(161) }))).toEqual([
      'reason: El motivo es demasiado largo (máximo 160 caracteres).',
    ])
  })

  it('lista: estado, búsqueda y página', () => {
    expect(ListOrdersQuerySchema.parse({})).toEqual({ estado: 'todos', pagina: 1 })
    expect(ListOrdersQuerySchema.parse({ estado: 'cancelado', pagina: '2', buscar: ' 292 ' })).toEqual({
      estado: 'cancelado',
      pagina: 2,
      buscar: '292',
    })
    expect(ListOrdersQuerySchema.safeParse({ estado: 'perdido' }).success).toBe(false)
  })
})
