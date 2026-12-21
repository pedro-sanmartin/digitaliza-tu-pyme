import { http } from '@/app/http'

/** Contratos de `/api/v1/payments` (specs 4B-1 y 4C-1; Swagger en `/api/v1/docs/`). */

export type PaymentStatus = 'pendiente' | 'aprobado' | 'rechazado' | 'anulado'
export type PaymentGateway = 'webpay' | 'mercadopago'

export interface Payment {
  id: string
  gateway: PaymentGateway
  createdAt: string
  months: number
  amountClp: number
  status: PaymentStatus
  /** Solo los 4 últimos dígitos que informa la pasarela. */
  cardLast4: string | null
  paidAt: string | null
}

export interface WebpayStart {
  /** Formulario de WebPay: se le envía `token_ws` por POST. */
  url: string
  token: string
}

export interface MercadoPagoStart {
  /** Checkout de Mercado Pago (o la página de demostración): el navegador va a esta URL. */
  url: string
}

export const paymentsApi = {
  startWebpay: (months: number): Promise<WebpayStart> => http.post<WebpayStart>('/payments/webpay', { months }),
  startMercadoPago: (months: number): Promise<MercadoPagoStart> =>
    http.post<MercadoPagoStart>('/payments/mercadopago', { months }),
  list: async (): Promise<Payment[]> => (await http.get<{ payments: Payment[] }>('/payments')).payments,
}
