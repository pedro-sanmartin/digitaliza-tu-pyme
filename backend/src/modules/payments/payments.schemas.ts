import { z } from 'zod'
import { isPayableMonths } from './payments.rules.js'

/** Contratos de `/api/v1/payments` (specs 4B-1 y 4C-1). */

const MONTHS_MESSAGE = 'Elige 1, 3, 6 o 12 meses.'

export const StartWebpayBodySchema = z
  .object({
    months: z
      .number({ error: MONTHS_MESSAGE })
      .int(MONTHS_MESSAGE)
      .refine(isPayableMonths, MONTHS_MESSAGE)
      .meta({ description: 'Meses del Plan Emprendedor que se pagan: 1, 3, 6 o 12 (decisión 1).', example: 3 }),
  })
  .strict()
  .meta({ id: 'StartPaymentBody' })

export const WebpayStartSchema = z
  .object({
    url: z.url().meta({ description: 'Formulario de WebPay: el navegador le envía `token_ws` por POST.' }),
    token: z.string(),
  })
  .meta({ id: 'WebpayStart' })
export type WebpayStartDto = z.infer<typeof WebpayStartSchema>

export const MercadoPagoStartSchema = z
  .object({
    url: z.url().meta({ description: 'Checkout de Mercado Pago (o la página de demostración): el navegador va a esta URL.' }),
  })
  .meta({ id: 'MercadoPagoStart' })

export const PaymentSchema = z
  .object({
    id: z.uuid(),
    gateway: z.enum(['webpay', 'mercadopago']).meta({ description: 'Medio de pago (spec 4C-1).' }),
    createdAt: z.iso.datetime(),
    months: z.number().int(),
    amountClp: z.number().int().meta({ example: 29970 }),
    status: z.enum(['pendiente', 'aprobado', 'rechazado', 'anulado']),
    cardLast4: z.string().nullable().meta({ description: 'Solo los 4 últimos dígitos que informa la pasarela.', example: '6623' }),
    paidAt: z.iso.datetime().nullable(),
  })
  .meta({ id: 'Payment' })
export type PaymentDto = z.infer<typeof PaymentSchema>

export const PaymentsSchema = z.object({ payments: z.array(PaymentSchema) }).meta({ id: 'Payments' })

/** Parámetros con que vuelve WebPay (GET o POST de formulario). */
export const WebpayReturnSchema = z
  .object({
    token_ws: z.string().optional(),
    TBK_TOKEN: z.string().optional(),
    TBK_ORDEN_COMPRA: z.string().optional(),
    TBK_ID_SESION: z.string().optional(),
  })
  .meta({ id: 'WebpayReturn' })

/** Parámetros con que vuelve Checkout Pro (solo se usan los ids; el estado se consulta en Mercado Pago). */
export const MercadoPagoReturnSchema = z
  .object({
    payment_id: z.string().optional(),
    collection_id: z.string().optional(),
    external_reference: z.string().optional(),
    preference_id: z.string().optional(),
    status: z.string().optional(),
    collection_status: z.string().optional(),
  })
  .meta({ id: 'MercadoPagoReturn' })

/** Aviso del webhook (solo `type` y `data.id`; el resto se consulta en Mercado Pago). */
export const MercadoPagoWebhookSchema = z
  .object({
    type: z.string().max(60).optional(),
    action: z.string().max(60).optional(),
    data: z.object({ id: z.union([z.string().max(40), z.number().int()]).optional() }).optional(),
  })
  .meta({ id: 'MercadoPagoWebhook' })
