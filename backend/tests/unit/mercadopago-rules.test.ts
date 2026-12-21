import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { toMpPayment } from '../../src/modules/payments/mercadopago-gateway.js'
import {
  canApply,
  isValidSignature,
  mpDetail,
  mpOutcome,
  parseSignature,
  reconcileOutcome,
  returnParam,
  signatureManifest,
  type MpPayment,
} from '../../src/modules/payments/mercadopago.rules.js'

/** Reglas de Mercado Pago (spec 4C-1): firma del webhook y qué significa cada estado de pago. */

const expected = { amountClp: 29970, buyOrder: 'DTPABC123' }
const mp = (change: Partial<MpPayment> = {}): MpPayment => ({
  id: '1234567890',
  status: 'approved',
  statusDetail: 'accredited',
  externalReference: 'DTPABC123',
  amount: 29970,
  cardLast4: '4242',
  ...change,
})

describe('mpOutcome', () => {
  it('approved con el mismo monto y orden = aprobado; si no, rechazado', () => {
    expect(mpOutcome(mp(), expected)).toBe('aprobado')
    expect(mpOutcome(mp({ amount: 1 }), expected)).toBe('rechazado')
    expect(mpOutcome(mp({ externalReference: 'OTRA' }), expected)).toBe('rechazado')
  })

  it('rejected, cancelled, pending y desconocidos', () => {
    expect(mpOutcome(mp({ status: 'rejected' }), expected)).toBe('rechazado')
    for (const status of ['cancelled', 'refunded', 'charged_back']) expect(mpOutcome(mp({ status }), expected)).toBe('anulado')
    for (const status of ['pending', 'in_process', 'authorized', 'unknown']) expect(mpOutcome(mp({ status }), expected)).toBe('pendiente')
  })
})

describe('canApply', () => {
  it('un aprobado no cambia; pendiente no cierra nada; rechazado o anulado pueden pasar a aprobado', () => {
    expect(canApply('pendiente', 'aprobado')).toBe(true)
    expect(canApply('pendiente', 'rechazado')).toBe(true)
    expect(canApply('pendiente', 'pendiente')).toBe(false)
    expect(canApply('aprobado', 'aprobado')).toBe(false)
    expect(canApply('aprobado', 'anulado')).toBe(false)
    expect(canApply('rechazado', 'aprobado')).toBe(true)
    expect(canApply('anulado', 'aprobado')).toBe(true)
    expect(canApply('rechazado', 'anulado')).toBe(false)
  })
})

describe('reconcileOutcome', () => {
  it('un aprobado gana; uno en curso hace esperar; sin pagos, anulado', () => {
    const rejected = mp({ id: '1', status: 'rejected' })
    const approved = mp({ id: '2' })
    expect(reconcileOutcome([rejected, approved], expected)).toEqual({ outcome: 'aprobado', payment: approved })
    expect(reconcileOutcome([rejected, mp({ id: '3', status: 'in_process' })], expected)).toEqual({ outcome: 'pendiente', payment: null })
    expect(reconcileOutcome([rejected], expected)).toEqual({ outcome: 'rechazado', payment: rejected })
    expect(reconcileOutcome([], expected)).toEqual({ outcome: 'anulado', payment: null })
  })
})

describe('firma del webhook', () => {
  const secret = 'secreto-de-prueba'
  const sign = (manifest: string, key = secret) => createHmac('sha256', key).update(manifest).digest('hex')
  const header = (dataId: string, requestId: string, ts = '1704908010', key = secret) =>
    `ts=${ts},v1=${sign(`id:${dataId};request-id:${requestId};ts:${ts};`, key)}`

  it('arma la plantilla de Mercado Pago y omite lo que falta', () => {
    expect(signatureManifest({ dataId: 'ABC123', requestId: 'r-1', ts: '10' })).toBe('id:abc123;request-id:r-1;ts:10;')
    expect(signatureManifest({ dataId: null, requestId: null, ts: '10' })).toBe('ts:10;')
  })

  it('lee ts y v1 en cualquier orden y rechaza lo mal formado', () => {
    const v1 = 'a'.repeat(64)
    expect(parseSignature(`v1=${v1}, ts=123`)).toEqual({ ts: '123', v1 })
    expect(parseSignature(undefined)).toBeNull()
    expect(parseSignature('ts=abc,v1=xyz')).toBeNull()
    expect(parseSignature(`ts=1,v1=${'a'.repeat(63)}`)).toBeNull()
    expect(parseSignature('x'.repeat(301))).toBeNull()
  })

  it('valida en tiempo constante; otro id, otro request-id, otro secreto o sin secreto no pasan', () => {
    const valid = header('123', 'req-1')
    expect(isValidSignature({ header: valid, requestId: 'req-1', dataId: '123', secret })).toBe(true)
    expect(isValidSignature({ header: valid, requestId: 'req-1', dataId: '124', secret })).toBe(false)
    expect(isValidSignature({ header: valid, requestId: 'req-2', dataId: '123', secret })).toBe(false)
    expect(isValidSignature({ header: valid, requestId: 'req-1', dataId: '123', secret: 'otro' })).toBe(false)
    expect(isValidSignature({ header: valid, requestId: 'req-1', dataId: '123', secret: null })).toBe(false)
    expect(isValidSignature({ header: undefined, requestId: 'req-1', dataId: '123', secret })).toBe(false)
  })
})

describe('otros', () => {
  it('returnParam ignora null, "null", vacíos y valores largos', () => {
    expect(returnParam('123')).toBe('123')
    for (const value of [null, undefined, '', 'null', 'x'.repeat(121), 5]) expect(returnParam(value)).toBeNull()
  })

  it('mpDetail y toMpPayment solo guardan lo necesario', () => {
    expect(mpDetail(mp(), 'conciliación')).toBe('conciliación · estado approved · detalle accredited')
    expect(mpDetail(null)).toBeNull()
    expect(
      toMpPayment({ id: 99, status: 'approved', external_reference: 'DTP1', transaction_amount: 9990, card: { last_four_digits: '1234' } }),
    ).toEqual({ id: '99', status: 'approved', statusDetail: null, externalReference: 'DTP1', amount: 9990, cardLast4: '1234' })
    expect(toMpPayment({ card: { last_four_digits: '12345' } })).toMatchObject({ id: '', status: 'unknown', cardLast4: null })
  })
})
