import { http } from '@/app/http'

/** Contratos de `/api/v1/support`, `/api/v1/nps` y `/api/v1/admin` (spec 4D-1; Swagger en `/api/v1/docs/`). */

export const TICKET_CATEGORIES = {
  cuenta: 'Mi cuenta',
  pagos: 'Pagos y plan',
  catalogo: 'Productos e inventario',
  pedidos: 'Pedidos y vitrina',
  otro: 'Otro tema',
} as const
export type TicketCategory = keyof typeof TICKET_CATEGORIES

export const TICKET_STATUSES = {
  abierto: 'Abierto',
  en_curso: 'En curso',
  resuelto: 'Resuelto',
} as const
export type TicketStatus = keyof typeof TICKET_STATUSES

export interface Ticket {
  id: string
  subject: string
  category: { code: TicketCategory; label: string }
  description: string
  status: TicketStatus
  reply: string | null
  repliedAt: string | null
  createdAt: string
}

export interface NewTicketInput {
  subject: string
  category: TicketCategory
  description: string
}

export interface InboxTicket extends Ticket {
  store: { name: string; slug: string }
  contact: { name: string; email: string; whatsapp: string | null }
  updatedAt: string
}

export type InboxFilter = TicketStatus | 'todos'

export interface Inbox {
  tickets: InboxTicket[]
  counts: Record<TicketStatus, number>
}

export interface UpdateTicketInput {
  status: TicketStatus
  reply?: string
}

export interface NpsInput {
  score: number
  comment?: string
}

export interface NpsSummary {
  days: number
  responses: number
  promoters: number
  passives: number
  detractors: number
  /** −100 a 100; `null` sin respuestas. */
  score: number | null
  comments: { score: number; comment: string; store: string; createdAt: string }[]
}

export const supportApi = {
  myTickets: () => http.get<{ tickets: Ticket[] }>('/support/tickets').then(({ tickets }) => tickets),
  createTicket: (input: NewTicketInput) =>
    http.post<{ ticket: Ticket }>('/support/tickets', input).then(({ ticket }) => ticket),
  npsStatus: () => http.get<{ due: boolean }>('/nps/me').then(({ due }) => due),
  answerNps: (input: NpsInput) => http.post<{ saved: true }>('/nps', input),
  inbox: (filter: InboxFilter) => http.get<Inbox>(`/admin/support/tickets?estado=${encodeURIComponent(filter)}`),
  updateTicket: (id: string, input: UpdateTicketInput) =>
    http
      .patch<{ ticket: InboxTicket }>(`/admin/support/tickets/${encodeURIComponent(id)}`, input)
      .then(({ ticket }) => ticket),
  npsSummary: () => http.get<NpsSummary>('/admin/nps'),
}
