import { describe, expect, it } from 'vitest'
import {
  amountFor,
  BUY_ORDER_MAX,
  commitOutcome,
  interpretReturn,
  isPayableMonths,
  newBuyOrder,
  statusOutcome,
  technicalDetail,
} from '../../src/modules/payments/payments.rules.js'
import { toWebpayResult, type WebpayResult } from '../../src/modules/payments/webpay-gateway.js'

/** Reglas puras de los pagos con WebPay (spec 4B-1). */

const expected = { amountClp: 29970, buyOrder: 'DTP123' }
const result = (overrides: Partial<WebpayResult> = {}): WebpayResult => ({
  status: 'AUTHORIZED',
  responseCode: 0,
  amount: 29970,
  buyOrder: 'DTP123',
  authorizationCode: '1213',
  cardLast4: '6623',
  ...overrides,
})

describe('meses y monto (decisión 1)', () => {
  it('solo 1, 3, 6 o 12 meses', () => {
    expect([1, 3, 6, 12].every(isPayableMonths)).toBe(true)
    expect([0, 2, 4, 5, 7, 11, 13, 1.5, -1].some(isPayableMonths)).toBe(false)
  })

  it('el monto es el precio mensual por los meses', () => {
    expect(amountFor(9990, 1)).toBe(9990)
    expect(amountFor(9990, 3)).toBe(29970)
    expect(amountFor(9990, 12)).toBe(119880)
  })
})

describe('orden de compra', () => {
  it('empieza con DTP, cabe en los 26 caracteres de WebPay y solo usa letras y números', () => {
    const order = newBuyOrder(new Date('2026-12-21T15:00:00Z'))
    expect(order.length).toBeLessThanOrEqual(BUY_ORDER_MAX)
    expect(order).toMatch(/^DTP[0-9A-Z]+$/)
  })

  it('cambia con el azar aunque la hora sea la misma', () => {
    const now = new Date('2026-12-21T15:00:00Z')
    const a = newBuyOrder(now, () => Buffer.from('0000000000000001', 'hex'))
    const b = newBuyOrder(now, () => Buffer.from('0000000000000002', 'hex'))
    expect(a).not.toBe(b)
    expect(new Set(Array.from({ length: 200 }, () => newBuyOrder(now))).size).toBe(200)
  })
})

describe('retorno de WebPay (decisión 3)', () => {
  it('solo token_ws: confirmar', () => {
    expect(interpretReturn({ token_ws: 'tok' })).toEqual({ kind: 'commit', token: 'tok' })
  })

  it('TBK_TOKEN: la persona anuló', () => {
    expect(interpretReturn({ TBK_TOKEN: 'tok', TBK_ORDEN_COMPRA: 'DTP1', TBK_ID_SESION: 's' })).toEqual({
      kind: 'aborted',
      token: 'tok',
      buyOrder: 'DTP1',
    })
  })

  it('solo TBK_ORDEN_COMPRA: se acabó el tiempo', () => {
    expect(interpretReturn({ TBK_ORDEN_COMPRA: 'DTP1', TBK_ID_SESION: 's' })).toEqual({
      kind: 'aborted',
      token: null,
      buyOrder: 'DTP1',
    })
  })

  it('token_ws y TBK_TOKEN juntos: error en el formulario', () => {
    expect(interpretReturn({ token_ws: 'tok', TBK_TOKEN: 'tok' })).toEqual({ kind: 'form-error', token: 'tok' })
  })

  it('sin nada, vacío o demasiado largo: inválido', () => {
    expect(interpretReturn({})).toEqual({ kind: 'invalid' })
    expect(interpretReturn({ token_ws: '' })).toEqual({ kind: 'invalid' })
    expect(interpretReturn({ token_ws: 'x'.repeat(121) })).toEqual({ kind: 'invalid' })
  })
})

describe('resultado de commit y status', () => {
  it('aprobado solo con AUTHORIZED, código 0, el monto y la orden esperados', () => {
    expect(commitOutcome(result(), expected)).toBe('aprobado')
    expect(commitOutcome(result({ responseCode: -1 }), expected)).toBe('rechazado')
    expect(commitOutcome(result({ status: 'FAILED' }), expected)).toBe('rechazado')
    expect(commitOutcome(result({ amount: 9990 }), expected)).toBe('rechazado')
    expect(commitOutcome(result({ buyOrder: 'OTRA' }), expected)).toBe('rechazado')
  })

  it('conciliación: INITIALIZED es anulado; los demás, rechazado (decisión 4)', () => {
    expect(statusOutcome(result(), expected)).toBe('aprobado')
    expect(statusOutcome(result({ status: 'INITIALIZED', responseCode: null }), expected)).toBe('anulado')
    expect(statusOutcome(result({ status: 'REVERSED' }), expected)).toBe('rechazado')
    expect(statusOutcome(result({ status: 'FAILED', responseCode: -1 }), expected)).toBe('rechazado')
  })

  it('el detalle técnico no pasa de 500 caracteres', () => {
    expect(technicalDetail(result({ status: 'FAILED', responseCode: -1 }), 'retorno')).toBe('retorno · estado FAILED · código -1')
    expect(technicalDetail(null, 'x'.repeat(600))).toHaveLength(500)
  })
})

describe('respuesta de Transbank', () => {
  it('se normaliza y de la tarjeta solo quedan los 4 últimos dígitos', () => {
    expect(
      toWebpayResult({
        vci: 'TSY',
        amount: 9990,
        status: 'AUTHORIZED',
        buy_order: 'DTP1',
        session_id: 'tienda',
        card_detail: { card_number: '6623' },
        accounting_date: '1221',
        transaction_date: '2026-12-21T15:00:00.000Z',
        authorization_code: '1213',
        payment_type_code: 'VN',
        response_code: 0,
        installments_number: 0,
      }),
    ).toEqual({ status: 'AUTHORIZED', responseCode: 0, amount: 9990, buyOrder: 'DTP1', authorizationCode: '1213', cardLast4: '6623' })
  })

  it('una respuesta incompleta no se toma como aprobada', () => {
    const empty = toWebpayResult({})
    expect(empty).toMatchObject({ status: 'DESCONOCIDO', responseCode: null, buyOrder: '', cardLast4: null })
    expect(commitOutcome(empty, expected)).toBe('rechazado')
    expect(toWebpayResult({ card_detail: { card_number: 'XXXX' } }).cardLast4).toBeNull()
  })
})
