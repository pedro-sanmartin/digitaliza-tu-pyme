import { z } from 'zod'
import { isPayableMonths } from './payments.rules.js'

/** Contratos de `/api/v1/payments` (spec 4B-1). */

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
  .meta({ id: 'StartWebpayBody' })

export const WebpayStartSchema = z
  .object({
    url: z.url().meta({ description: 'Formulario de WebPay: el navegador le envía `token_ws` por POST.' }),
    token: z.string(),
  })
  .meta({ id: 'WebpayStart' })
export type WebpayStartDto = z.infer<typeof WebpayStartSchema>

export const PaymentSchema = z
  .object({
    id: z.uuid(),
    createdAt: z.iso.datetime(),
    months: z.number().int(),
    amountClp: z.number().int().meta({ example: 29970 }),
    status: z.enum(['pendiente', 'aprobado', 'rechazado', 'anulado']),
    cardLast4: z.string().nullable().meta({ description: 'Solo los 4 últimos dígitos que informa Transbank.', example: '6623' }),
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
