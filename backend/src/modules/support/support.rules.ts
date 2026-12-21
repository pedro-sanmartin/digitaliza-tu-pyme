/** Reglas puras de soporte y de la encuesta NPS (spec 4D-1). */

export const TICKET_STATUSES = ['abierto', 'en_curso', 'resuelto'] as const
export type TicketStatus = (typeof TICKET_STATUSES)[number]

/** Categorías de un ticket (código → etiqueta); el CHECK de la BD acepta los mismos códigos. */
export const TICKET_CATEGORIES = {
  cuenta: 'Mi cuenta',
  pagos: 'Pagos y plan',
  catalogo: 'Productos e inventario',
  pedidos: 'Pedidos y vitrina',
  otro: 'Otro tema',
} as const
export type TicketCategory = keyof typeof TICKET_CATEGORIES

/** Tickets sin resolver que una tienda puede tener a la vez (alcance 2). */
export const MAX_OPEN_TICKETS = 5

/** La encuesta aparece desde los 7 días de la tienda y como máximo una vez cada 90 días (decisión 3). */
export const NPS_MIN_STORE_DAYS = 7
export const NPS_INTERVAL_DAYS = 90

const DAY_MS = 86_400_000

export function isNpsDue(storeCreatedAt: Date, lastAnsweredAt: Date | null, now: Date): boolean {
  if (now.getTime() - storeCreatedAt.getTime() < NPS_MIN_STORE_DAYS * DAY_MS) return false
  return !lastAnsweredAt || now.getTime() - lastAnsweredAt.getTime() >= NPS_INTERVAL_DAYS * DAY_MS
}

export interface NpsBreakdown {
  responses: number
  promoters: number
  passives: number
  detractors: number
  /** De −100 a 100; `null` sin respuestas. */
  score: number | null
}

/** NPS = % de promotores (9–10) − % de detractores (0–6), redondeado. */
export function npsBreakdown(scores: number[]): NpsBreakdown {
  const promoters = scores.filter((score) => score >= 9).length
  const detractors = scores.filter((score) => score <= 6).length
  const responses = scores.length
  return {
    responses,
    promoters,
    passives: responses - promoters - detractors,
    detractors,
    score: responses === 0 ? null : Math.round(((promoters - detractors) / responses) * 100),
  }
}
