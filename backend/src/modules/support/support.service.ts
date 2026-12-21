import type { PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import {
  isNpsDue,
  MAX_OPEN_TICKETS,
  NPS_INTERVAL_DAYS,
  npsBreakdown,
  TICKET_CATEGORIES,
  TICKET_STATUSES,
  type TicketCategory,
  type TicketStatus,
} from './support.rules.js'
import type {
  CreateTicketBody,
  InboxTicketDto,
  NpsBody,
  NpsSummaryDto,
  TicketDto,
  UpdateTicketBody,
} from './support.schemas.js'

/** Soporte y encuesta NPS (spec 4D-1). El emprendedor ve solo lo suyo; la bandeja es de `admin_plataforma`. */

export const NO_STORE = 'Crea tu tienda antes de escribirnos.'
export const TOO_MANY_OPEN = `Tienes ${MAX_OPEN_TICKETS} solicitudes abiertas. Espera nuestra respuesta antes de enviar otra.`
export const NPS_NOT_DUE = 'Ya respondiste la encuesta. ¡Gracias!'
export const RESOLVE_NEEDS_REPLY = 'Escribe una respuesta antes de marcarlo como resuelto.'
const INBOX_LIMIT = 100
const NPS_COMMENTS = 10

interface TicketRow {
  id: string
  subject: string
  category: string
  description: string
  status: string
  reply: string | null
  repliedAt: Date | null
  createdAt: Date
}

const TICKET_FIELDS = {
  id: true,
  subject: true,
  category: true,
  description: true,
  status: true,
  reply: true,
  repliedAt: true,
  createdAt: true,
} as const

const isCategory = (value: string): value is TicketCategory => value in TICKET_CATEGORIES

function toTicketDto(row: TicketRow): TicketDto {
  const code = isCategory(row.category) ? row.category : 'otro'
  return {
    id: row.id,
    subject: row.subject,
    category: { code, label: TICKET_CATEGORIES[code] },
    description: row.description,
    status: row.status as TicketStatus,
    reply: row.reply,
    repliedAt: row.repliedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }
}

export class SupportService {
  constructor(
    private readonly db: PrismaClient,
    private readonly clock: Clock,
  ) {}

  // --- Emprendedor ------------------------------------------------------------------------------

  async createTicket(actor: Actor, body: CreateTicketBody): Promise<TicketDto> {
    const store = await this.storeOf(actor.userId)
    return this.db.$transaction(async (tx) => {
      // Bloquea la tienda para contar los abiertos sin carreras.
      await tx.$queryRaw`SELECT id FROM tiendas WHERE id = ${store.id}::uuid FOR UPDATE`
      const open = await tx.supportTicket.count({ where: { storeId: store.id, status: { in: ['abierto', 'en_curso'] } } })
      if (open >= MAX_OPEN_TICKETS) throw new HttpError(409, TOO_MANY_OPEN)
      const now = this.clock()
      const ticket = await tx.supportTicket.create({
        data: {
          storeId: store.id,
          userId: actor.userId,
          subject: body.subject,
          category: body.category,
          description: body.description,
          status: 'abierto',
          createdAt: now,
          updatedAt: now,
        },
        select: TICKET_FIELDS,
      })
      await recordAudit(tx, {
        action: 'ticket.create',
        entity: 'ticket_soporte',
        entityId: ticket.id,
        actorId: actor.userId,
        storeId: store.id,
        newValue: { category: body.category, status: 'abierto' },
        correlationId: actor.correlationId,
      })
      return toTicketDto(ticket)
    })
  }

  async myTickets(actor: Actor): Promise<TicketDto[]> {
    const store = await this.storeOf(actor.userId)
    const rows = await this.db.supportTicket.findMany({
      where: { storeId: store.id },
      select: TICKET_FIELDS,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 50,
    })
    return rows.map(toTicketDto)
  }

  async npsStatus(actor: Actor): Promise<{ due: boolean }> {
    const store = await this.storeOf(actor.userId)
    return { due: await this.isDue(store) }
  }

  async answerNps(actor: Actor, body: NpsBody): Promise<void> {
    const store = await this.storeOf(actor.userId)
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tiendas WHERE id = ${store.id}::uuid FOR UPDATE`
      const last = await tx.npsSurvey.findFirst({ where: { storeId: store.id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } })
      if (!isNpsDue(store.createdAt, last?.createdAt ?? null, this.clock())) throw new HttpError(409, NPS_NOT_DUE)
      await tx.npsSurvey.create({
        data: { storeId: store.id, userId: actor.userId, score: body.score, comment: body.comment || null, createdAt: this.clock() },
      })
    })
  }

  // --- Bandeja (admin_plataforma) ---------------------------------------------------------------

  async inbox(status: TicketStatus | 'todos'): Promise<{ tickets: InboxTicketDto[]; counts: Record<TicketStatus, number> }> {
    const [rows, grouped] = await Promise.all([
      this.db.supportTicket.findMany({
        where: status === 'todos' ? {} : { status },
        select: {
          ...TICKET_FIELDS,
          updatedAt: true,
          store: { select: { name: true, slug: true } },
          user: { select: { name: true, email: true, phone: true } },
        },
        orderBy: [{ createdAt: status === 'abierto' ? 'asc' : 'desc' }, { id: 'asc' }],
        take: INBOX_LIMIT,
      }),
      this.db.supportTicket.groupBy({ by: ['status'], _count: { _all: true } }),
    ])
    const counts = Object.fromEntries(TICKET_STATUSES.map((value) => [value, 0])) as Record<TicketStatus, number>
    for (const group of grouped) if (group.status in counts) counts[group.status as TicketStatus] = group._count._all
    return {
      counts,
      tickets: rows.map((row) => ({
        ...toTicketDto(row),
        store: row.store,
        contact: { name: row.user.name, email: row.user.email, whatsapp: row.user.phone },
        updatedAt: row.updatedAt.toISOString(),
      })),
    }
  }

  async updateTicket(actor: Actor, id: string, body: UpdateTicketBody): Promise<TicketDto> {
    return this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM tickets_soporte WHERE id = ${id}::uuid FOR UPDATE`
      if (rows.length === 0) throw new HttpError(404, 'Ticket no encontrado.')
      const ticket = await tx.supportTicket.findUniqueOrThrow({ where: { id }, select: { ...TICKET_FIELDS, storeId: true } })
      const reply = body.reply ?? ticket.reply
      if (body.status === 'resuelto' && !reply) {
        throw new HttpError(422, 'Revisa los campos marcados.', [{ path: 'reply', message: RESOLVE_NEEDS_REPLY, code: 'custom' }])
      }
      const now = this.clock()
      const updated = await tx.supportTicket.update({
        where: { id },
        data: {
          status: body.status,
          updatedAt: now,
          ...(body.reply !== undefined && { reply: body.reply, repliedAt: now, repliedById: actor.userId }),
        },
        select: TICKET_FIELDS,
      })
      await recordAudit(tx, {
        action: 'ticket.update',
        entity: 'ticket_soporte',
        entityId: id,
        actorId: actor.userId,
        storeId: ticket.storeId,
        previousValue: { status: ticket.status, replied: ticket.reply !== null },
        newValue: { status: body.status, replied: reply !== null },
        correlationId: actor.correlationId,
      })
      return toTicketDto(updated)
    })
  }

  async npsSummary(): Promise<NpsSummaryDto> {
    const since = new Date(this.clock().getTime() - NPS_INTERVAL_DAYS * 86_400_000)
    const rows = await this.db.npsSurvey.findMany({
      where: { createdAt: { gte: since } },
      select: { score: true, comment: true, createdAt: true, store: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    })
    return {
      days: NPS_INTERVAL_DAYS,
      ...npsBreakdown(rows.map((row) => row.score)),
      comments: rows
        .filter((row) => row.comment)
        .slice(0, NPS_COMMENTS)
        .map((row) => ({ score: row.score, comment: row.comment ?? '', store: row.store.name, createdAt: row.createdAt.toISOString() })),
    }
  }

  // --- Ayudas -----------------------------------------------------------------------------------

  private async storeOf(userId: string): Promise<{ id: string; createdAt: Date }> {
    const store = await this.db.store.findUnique({ where: { userId }, select: { id: true, createdAt: true } })
    if (!store) throw new HttpError(409, NO_STORE)
    return store
  }

  private async isDue(store: { id: string; createdAt: Date }): Promise<boolean> {
    const last = await this.db.npsSurvey.findFirst({ where: { storeId: store.id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } })
    return isNpsDue(store.createdAt, last?.createdAt ?? null, this.clock())
  }
}
