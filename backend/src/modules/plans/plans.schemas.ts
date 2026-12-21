import { z } from 'zod'

/** Contratos de `GET /api/v1/plans` y `GET /api/v1/subscriptions/me` (spec 4A-1). Solo lectura. */

export const PlanSchema = z
  .object({
    code: z.string().meta({ example: 'emprendedor' }),
    name: z.string().meta({ example: 'Plan Emprendedor' }),
    monthlyPriceClp: z.number().int().meta({ example: 9990 }),
    productLimit: z.number().int().nullable().meta({ description: '`null` = sin límite (RB-01).' }),
    advancedReports: z.boolean().meta({ description: 'Períodos libres, comparación, canales y CSV (D-08).' }),
  })
  .meta({ id: 'Plan' })
export type PlanDto = z.infer<typeof PlanSchema>

export const PlansSchema = z.object({ plans: z.array(PlanSchema) }).meta({ id: 'Plans' })

const PlanNoticeSchema = z
  .discriminatedUnion('kind', [
    z.object({
      kind: z.literal('expiring'),
      lastDay: z.iso.date(),
      daysLeft: z.number().int().meta({ description: '0 = vence hoy.' }),
    }),
    z.object({ kind: z.literal('expired'), lastDay: z.iso.date(), planName: z.string() }),
  ])
  .nullable()
  .meta({
    id: 'PlanNotice',
    description:
      'Aviso de la campana (decisión 4): el plan pagado vence en 3 días o menos, o venció hace 7 días o menos y la tienda volvió al gratuito.',
  })

export const MySubscriptionSchema = z
  .object({
    plan: PlanSchema,
    subscription: z.object({
      status: z.enum(['activa', 'vencida', 'cancelada']),
      startsAt: z.iso.datetime(),
      endsAt: z.iso.datetime().nullable().meta({ description: 'Medianoche de Chile al terminar el último día; `null` = sin término.' }),
      lastDay: z.iso.date().nullable().meta({ description: 'Último día de vigencia (hora de Chile).' }),
      daysLeft: z.number().int().nullable().meta({ description: 'Días que quedan contando hoy hasta el último día.' }),
    }),
    notice: PlanNoticeSchema,
  })
  .meta({ id: 'MySubscription' })
export type MySubscriptionDto = z.infer<typeof MySubscriptionSchema>
