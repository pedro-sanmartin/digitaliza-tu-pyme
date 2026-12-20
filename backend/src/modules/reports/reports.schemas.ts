import { z } from 'zod'
import { ORDER_CHANNELS } from '../orders/orders.schemas.js'
import { daysInclusive, MAX_RANGE_DAYS, parseIsoDate, REPORT_PERIODS } from './reports.rules.js'

/** Esquemas de los reportes (spec 3C-1). */

const DateSchema = z
  .string({ error: 'Usa una fecha AAAA-MM-DD.' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa una fecha AAAA-MM-DD.')
  .refine((value) => parseIsoDate(value) !== null, 'Esa fecha no existe.')
  .meta({ example: '2026-12-01' })

export const SalesReportQuerySchema = z
  .strictObject({
    period: z
      .enum(REPORT_PERIODS, { error: 'Período no válido.' })
      .default('7d')
      .meta({ description: 'Sin el Plan Emprendedor solo se acepta `7d`.' }),
    from: DateSchema.optional().meta({ description: 'Inicio (incluido); solo con `period=custom`.' }),
    to: DateSchema.optional().meta({ description: 'Término (incluido, hasta hoy); solo con `period=custom`.' }),
  })
  .superRefine((query, ctx) => {
    if (query.period !== 'custom') {
      for (const key of ['from', 'to'] as const) {
        if (query[key] !== undefined) {
          ctx.addIssue({ code: 'custom', path: [key], message: 'Usa las fechas solo con un período personalizado.' })
        }
      }
      return
    }
    if (query.from === undefined) ctx.addIssue({ code: 'custom', path: ['from'], message: 'Indica la fecha de inicio.' })
    if (query.to === undefined) ctx.addIssue({ code: 'custom', path: ['to'], message: 'Indica la fecha de término.' })
    const from = query.from === undefined ? null : parseIsoDate(query.from)
    const to = query.to === undefined ? null : parseIsoDate(query.to)
    if (!from || !to) return
    const days = daysInclusive(from, to)
    if (days < 1) {
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'La fecha de término debe ser igual o posterior a la de inicio.' })
    } else if (days > MAX_RANGE_DAYS) {
      ctx.addIssue({ code: 'custom', path: ['to'], message: `El período puede tener como máximo ${MAX_RANGE_DAYS} días.` })
    }
  })
export type SalesReportQuery = z.infer<typeof SalesReportQuerySchema>

const IsoDate = z.string().meta({ example: '2026-12-20' })
const Clp = z.number().int().meta({ description: 'Pesos chilenos, entero (RB-07).' })

export const SalesReportSchema = z
  .object({
    period: z.object({
      key: z.enum(REPORT_PERIODS),
      from: IsoDate,
      to: IsoDate,
      days: z.number().int(),
    }),
    plan: z.object({
      name: z.string(),
      advancedReports: z.boolean().meta({ description: 'Plan Emprendedor: períodos, comparación, canales y CSV (D-08).' }),
    }),
    summary: z.object({
      salesClp: Clp,
      orders: z.number().int(),
      averageTicketClp: Clp.nullable().meta({ description: '`null` sin pedidos.' }),
      topProduct: z.object({ name: z.string(), units: z.number().int() }).nullable(),
    }),
    series: z.object({
      granularity: z.enum(['day', 'week', 'month']).meta({ description: 'Día hasta 31 días, semana hasta 92, mes por sobre eso.' }),
      points: z.array(z.object({ start: IsoDate, end: IsoDate, totalClp: Clp, orders: z.number().int() })),
    }),
    topProducts: z.array(
      z.object({ productId: z.uuid(), name: z.string(), units: z.number().int(), totalClp: Clp }),
    ),
    comparison: z
      .object({
        from: IsoDate,
        to: IsoDate,
        salesClp: Clp,
        changePercent: z.number().int().nullable().meta({ description: '`null` si en el período anterior no hubo ventas.' }),
      })
      .nullable()
      .meta({ description: 'Solo con el Plan Emprendedor.' }),
    channels: z
      .array(z.object({ channel: z.enum(ORDER_CHANNELS), orders: z.number().int(), totalClp: Clp, percent: z.number().int() }))
      .nullable()
      .meta({ description: 'Solo con el Plan Emprendedor. Los porcentajes suman 100 (o 0 sin ventas).' }),
  })
  .meta({ id: 'SalesReport' })
export type SalesReportDto = z.infer<typeof SalesReportSchema>
