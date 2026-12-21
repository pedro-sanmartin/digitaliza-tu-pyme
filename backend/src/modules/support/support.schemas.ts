import { z } from 'zod'
import { TICKET_CATEGORIES, TICKET_STATUSES, type TicketCategory } from './support.rules.js'

/** Contratos de soporte y NPS (spec 4D-1). Los mismos esquemas generan el OpenAPI. */

const CATEGORY_CODES = Object.keys(TICKET_CATEGORIES) as [TicketCategory, ...TicketCategory[]]

export const CreateTicketBodySchema = z
  .strictObject({
    subject: z
      .string({ error: 'Escribe un asunto.' })
      .trim()
      .min(4, 'Escribe un asunto de al menos 4 caracteres.')
      .max(160, 'El asunto es demasiado largo (máximo 160 caracteres).'),
    category: z.enum(CATEGORY_CODES, { error: 'Elige un tema.' }),
    description: z
      .string({ error: 'Cuéntanos qué pasa.' })
      .trim()
      .min(10, 'Cuéntanos qué pasa con al menos 10 caracteres.')
      .max(2000, 'El mensaje es demasiado largo (máximo 2.000 caracteres).'),
  })
  .meta({ id: 'CreateTicketBody' })
export type CreateTicketBody = z.infer<typeof CreateTicketBodySchema>

export const TicketSchema = z
  .object({
    id: z.uuid(),
    subject: z.string(),
    category: z.object({ code: z.enum(CATEGORY_CODES), label: z.string() }),
    description: z.string(),
    status: z.enum(TICKET_STATUSES),
    reply: z.string().nullable(),
    repliedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Ticket' })
export type TicketDto = z.infer<typeof TicketSchema>

export const TicketsSchema = z.object({ tickets: z.array(TicketSchema) }).meta({ id: 'Tickets' })

export const TicketStatusFilterSchema = z
  .object({ estado: z.enum([...TICKET_STATUSES, 'todos']).default('abierto') })
  .meta({ id: 'TicketStatusFilter' })

const TicketCountsSchema = z.object({ abierto: z.number().int(), en_curso: z.number().int(), resuelto: z.number().int() })

export const InboxTicketSchema = TicketSchema.extend({
  store: z.object({ name: z.string(), slug: z.string() }),
  contact: z.object({ name: z.string(), email: z.string(), whatsapp: z.string().nullable() }),
  updatedAt: z.iso.datetime(),
}).meta({ id: 'InboxTicket' })
export type InboxTicketDto = z.infer<typeof InboxTicketSchema>

export const InboxSchema = z
  .object({ tickets: z.array(InboxTicketSchema), counts: TicketCountsSchema })
  .meta({ id: 'SupportInbox' })

export const TicketIdParamSchema = z.object({ id: z.uuid('Ticket no encontrado.') })

export const UpdateTicketBodySchema = z
  .strictObject({
    status: z.enum(TICKET_STATUSES, { error: 'Elige un estado.' }),
    reply: z
      .string()
      .trim()
      .min(2, 'Escribe una respuesta.')
      .max(2000, 'La respuesta es demasiado larga (máximo 2.000 caracteres).')
      .optional(),
  })
  .meta({ id: 'UpdateTicketBody', description: 'Para marcarlo `resuelto` el ticket necesita una respuesta.' })
export type UpdateTicketBody = z.infer<typeof UpdateTicketBodySchema>

export const NpsStatusSchema = z
  .object({ due: z.boolean().meta({ description: 'Si corresponde mostrar la encuesta (decisión 3).' }) })
  .meta({ id: 'NpsStatus' })

export const NpsBodySchema = z
  .strictObject({
    score: z.number({ error: 'Elige un número del 0 al 10.' }).int('Elige un número del 0 al 10.').min(0).max(10),
    comment: z.string().trim().max(500, 'El comentario es demasiado largo (máximo 500 caracteres).').optional(),
  })
  .meta({ id: 'NpsBody' })
export type NpsBody = z.infer<typeof NpsBodySchema>

export const NpsSummarySchema = z
  .object({
    days: z.number().int(),
    responses: z.number().int(),
    promoters: z.number().int(),
    passives: z.number().int(),
    detractors: z.number().int(),
    score: z.number().int().nullable().meta({ description: 'NPS de −100 a 100; null sin respuestas.' }),
    comments: z.array(z.object({ score: z.number().int(), comment: z.string(), store: z.string(), createdAt: z.iso.datetime() })),
  })
  .meta({ id: 'NpsSummary' })
export type NpsSummaryDto = z.infer<typeof NpsSummarySchema>
