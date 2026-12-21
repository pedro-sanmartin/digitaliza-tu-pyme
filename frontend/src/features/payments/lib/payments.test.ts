import { describe, expect, it, vi } from 'vitest'
import {
  gatewayDown,
  goToCheckout,
  monthsLabel,
  parseReturnResult,
  paymentDateTime,
  paymentDetail,
  returnMessage,
  submitToWebpay,
  totalText,
} from './payments'

/** Textos y reglas de los pagos con WebPay (spec 4B-1) y Mercado Pago (4C-1). */

describe('meses y total (decisión 1)', () => {
  it('"1 mes" y "N meses"', () => {
    expect(monthsLabel(1)).toBe('1 mes')
    expect(monthsLabel(12)).toBe('12 meses')
  })

  it('el total es el precio mensual por los meses', () => {
    expect(totalText(9990, 1)).toBe('$9.990 por 1 mes')
    expect(totalText(9990, 3)).toBe('$29.970 por 3 meses')
    expect(totalText(9990, 12)).toBe('$119.880 por 12 meses')
  })
})

describe('resultado al volver de WebPay', () => {
  it('solo acepta los resultados conocidos', () => {
    for (const value of ['aprobado', 'rechazado', 'anulado', 'pendiente', 'error']) expect(parseReturnResult(value)).toBe(value)
    expect(parseReturnResult('pagado')).toBeNull()
    expect(parseReturnResult(['aprobado'])).toBeNull()
    expect(parseReturnResult(undefined)).toBeNull()
  })

  it('un mensaje por resultado; el aprobado dice hasta cuándo quedó el plan', () => {
    expect(returnMessage('aprobado', '2027-03-21')).toBe('¡Listo! Tu Plan Emprendedor quedó activo hasta el 21 de marzo de 2027.')
    expect(returnMessage('aprobado')).toBe('¡Listo! Tu Plan Emprendedor quedó activo.')
    expect(returnMessage('rechazado')).toBe('Tu pago fue rechazado. No se hizo ningún cobro; puedes intentarlo de nuevo.')
    expect(returnMessage('anulado')).toBe('Anulaste el pago. No se hizo ningún cobro.')
    expect(returnMessage('pendiente')).toBe('Estamos confirmando tu pago con WebPay. Revisa en unos minutos.')
    expect(returnMessage('error')).toBe('No pudimos confirmar tu pago. Si se hizo el cobro, lo revisaremos y activaremos tu plan.')
  })
})

describe('fecha del pago', () => {
  it('en la hora de Chile', () => {
    expect(paymentDateTime('2026-12-21T15:30:00.000Z')).toBe('21 dic 2026, 12:30')
    // 02:10 UTC del 1 de enero es todavía el 31 de diciembre en Chile (UTC−3).
    expect(paymentDateTime('2027-01-01T02:10:00.000Z')).toBe('31 dic 2026, 23:10')
  })
})

describe('envío a WebPay', () => {
  it('hace un POST con token_ws al formulario de WebPay y lo retira', () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (this: HTMLFormElement) {
      expect(this.method).toBe('post')
      expect(this.action).toBe('https://webpay3gint.transbank.cl/webpayserver/initTransaction')
      expect(new FormData(this).get('token_ws')).toBe('tok_123')
      expect(document.body.contains(this)).toBe(true)
    })
    submitToWebpay('https://webpay3gint.transbank.cl/webpayserver/initTransaction', 'tok_123')
    expect(submit).toHaveBeenCalledTimes(1)
    expect(document.querySelector('form')).toBeNull()
    submit.mockRestore()
  })
})

describe('Mercado Pago (spec 4C-1)', () => {
  it('el detalle de cada pago dice su medio', () => {
    const createdAt = '2026-12-21T15:30:00.000Z'
    expect(paymentDetail({ createdAt, gateway: 'webpay', cardLast4: '6623' })).toBe('21 dic 2026, 12:30 · WebPay · Tarjeta terminada en 6623')
    expect(paymentDetail({ createdAt, gateway: 'mercadopago', cardLast4: null })).toBe('21 dic 2026, 12:30 · Mercado Pago')
  })

  it('el aviso cuando la pasarela no responde y la ida al checkout', () => {
    expect(gatewayDown('mercadopago')).toBe('No pudimos conectar con Mercado Pago. Intenta de nuevo en unos minutos.')
    const assign = vi.fn()
    goToCheckout('https://mp.example/checkout', { location: { assign } as unknown as Location })
    expect(assign).toHaveBeenCalledWith('https://mp.example/checkout')
  })
})
