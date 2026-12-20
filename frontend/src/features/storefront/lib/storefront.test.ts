import { describe, expect, it } from 'vitest'
import { ApiError } from '@/app/http'
import { DEFAULT_PALETTE } from '@/features/onboarding/data/palettes'
import {
  cartBarLabel,
  checkoutFailure,
  contrastRatio,
  displayPhone,
  headerTheme,
  noticeLink,
  noticeMessage,
  paymentText,
  quantityAnnouncement,
  storeInitial,
  validateCheckout,
  type ConfirmedOrder,
} from './storefront'

/** Spec 3B-2: cabecera, textos, formulario, errores de la API y aviso por WhatsApp. */

// Colores de las paletas del onboarding (datos de tienda): el primario de la marca es oscuro y su secundario, claro.
const DARK = DEFAULT_PALETTE.primary
const LIGHT = DEFAULT_PALETTE.secondary

async function apiError(status: number, body: Record<string, unknown> = {}): Promise<ApiError> {
  return ApiError.fromResponse(
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/problem+json' } }),
  )
}

describe('cabecera con el color de la tienda (decisión 3)', () => {
  it('el contraste se calcula como WCAG 2.1', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 0)
    expect(contrastRatio([255, 255, 255], [255, 255, 255])).toBeCloseTo(1, 5)
  })

  it('texto claro sobre un color oscuro, oscuro sobre uno claro y la marca si el color no sirve', () => {
    // Las paletas del onboarding (spec 1B-2) son oscuras: texto claro.
    expect(headerTheme(DARK)).toEqual({ background: DARK, textClass: 'text-on-primary' })
    expect(headerTheme(LIGHT)).toEqual({ background: LIGHT, textClass: 'text-on-surface' })
    expect(headerTheme(null)).toEqual({ background: null, textClass: 'text-on-primary' })
    expect(headerTheme('red')).toEqual({ background: null, textClass: 'text-on-primary' })
    expect(headerTheme(`${DARK}; color: red`)).toEqual({ background: null, textClass: 'text-on-primary' })
  })

  it('inicial del nombre para cuando no hay logo', () => {
    expect(storeInitial('  panadería Doña Rosa')).toBe('P')
    expect(storeInitial('')).toBe('?')
  })
})

describe('textos', () => {
  it('medios de pago, barra del pedido y anuncios', () => {
    expect(paymentText(['efectivo', 'transferencia'])).toBe('Pagas directamente a la tienda: Efectivo o Transferencia.')
    expect(paymentText(['efectivo', 'transferencia', 'a_coordinar'])).toBe(
      'Pagas directamente a la tienda: Efectivo, Transferencia o A coordinar por WhatsApp.',
    )
    expect(paymentText([])).toBe('')
    expect(cartBarLabel(3, 13_200)).toBe('Ver pedido (3) · $13.200')
    expect(quantityAnnouncement('Hallulla', 1, 2)).toBe('Agregaste Hallulla (2 en tu pedido).')
    expect(quantityAnnouncement('Hallulla', 2, 1)).toBe('Hallulla: 1 en tu pedido.')
    expect(quantityAnnouncement('Hallulla', 1, 0)).toBe('Quitaste Hallulla de tu pedido.')
  })
})

describe('formulario (decisión 3 de 3B-1)', () => {
  const valid = { customerName: 'Camila Rojas', customerPhone: '9 5555 1234', customerEmail: '' }

  it('nombre y celular obligatorios; correo opcional', () => {
    expect(validateCheckout(valid)).toEqual({})
    expect(validateCheckout({ ...valid, customerPhone: '+56 9 5555 1234', customerEmail: 'camila@correo.cl' })).toEqual({})
    expect(validateCheckout({ customerName: ' ', customerPhone: '', customerEmail: 'no-es-correo' })).toEqual({
      customerName: 'Ingresa tu nombre.',
      customerPhone: 'Ingresa tu celular.',
      customerEmail: 'Ingresa un correo válido.',
    })
    expect(validateCheckout({ ...valid, customerPhone: '2 2345 6789' }).customerPhone).toBe(
      'Ingresa un celular chileno de 9 dígitos que empiece con 9.',
    )
    expect(displayPhone('+56955551234')).toBe('9 5555 1234')
  })

  it('ubica los errores de la API en su línea o campo', async () => {
    const sent = ['p-hallulla', 'p-torta']
    const stock = checkoutFailure(
      await apiError(409, {
        detail: 'No hay stock suficiente para este pedido.',
        errors: [{ path: 'items.1.quantity', message: 'Solo queda 1 unidad de Torta; el pedido lleva 2.', code: 'custom' }],
      }),
      sent,
    )
    expect(stock.byLine).toEqual({ 'p-torta': 'Solo queda 1 unidad de Torta; el pedido lleva 2.' })
    expect(stock.message).toBe('Revisa los productos marcados en tu pedido.')

    const field = checkoutFailure(
      await apiError(422, { errors: [{ path: 'customerPhone', message: 'Ingresa tu celular.', code: 'custom' }] }),
      sent,
    )
    expect(field).toMatchObject({ fields: { customerPhone: 'Ingresa tu celular.' }, message: null, byLine: {} })

    expect((await checkoutFailure(await apiError(429), sent)).message).toBe(
      'Hiciste varios pedidos seguidos. Espera un rato o escríbele a la tienda.',
    )
    expect(checkoutFailure(await apiError(404, { detail: 'Tienda no encontrada' }), sent)).toMatchObject({ storeGone: true })
    expect(checkoutFailure(ApiError.network(), sent)).toMatchObject({ retryable: true })
    expect(checkoutFailure(await apiError(400, { detail: 'No pudimos registrar el pedido.' }), sent).message).toBe(
      'No pudimos registrar el pedido.',
    )
  })
})

describe('aviso por WhatsApp (decisión 5)', () => {
  const order: ConfirmedOrder = {
    storeName: 'Panadería Doña Rosa',
    storeWhatsapp: '+56900000000',
    orderCode: 'PED-294', // sin "#": check-tokens lo leería como color hex
    customerName: 'Camila Rojas',
    lines: [
      { name: 'Hallulla', quantity: 6 },
      { name: 'Marraqueta', quantity: 4 },
    ],
    totalClp: 13_200,
  }

  it('mensaje ya escrito al número de la tienda', () => {
    const message =
      'Hola Panadería Doña Rosa, hice el pedido PED-294 en tu vitrina: 6 Hallulla y 4 Marraqueta. Total: $13.200. Soy Camila Rojas.'
    expect(noticeMessage(order)).toBe(message)
    expect(noticeLink(order)).toBe(`https://wa.me/56900000000?text=${encodeURIComponent(message)}`)
  })

  it('sin número de la tienda no hay enlace', () => {
    expect(noticeLink({ ...order, storeWhatsapp: null })).toBeNull()
  })
})
