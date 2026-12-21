import { TICKET_CATEGORIES, type InboxFilter, type TicketCategory, type TicketStatus } from '../api/support.api'

/** Reglas del soporte y la encuesta en el cliente (spec 4D-1). La API valida lo mismo. */

export type Errors<F extends string> = Partial<Record<F, string>>

export const SUBJECT_MAX = 160
export const DESCRIPTION_MAX = 2000
export const REPLY_MAX = 2000
export const NPS_COMMENT_MAX = 500

export interface TicketForm {
  subject: string
  category: string
  description: string
}

export const isTicketCategory = (value: string): value is TicketCategory => value in TICKET_CATEGORIES

export function validateTicket(form: TicketForm): Errors<keyof TicketForm> {
  const errors: Errors<keyof TicketForm> = {}
  const subject = form.subject.trim()
  if (subject.length < 4) errors.subject = 'Escribe un asunto de al menos 4 caracteres.'
  else if (subject.length > SUBJECT_MAX) errors.subject = `El asunto es demasiado largo (máximo ${SUBJECT_MAX} caracteres).`
  if (!isTicketCategory(form.category)) errors.category = 'Elige un tema.'
  const description = form.description.trim()
  if (description.length < 10) errors.description = 'Cuéntanos qué pasa con al menos 10 caracteres.'
  else if (description.length > DESCRIPTION_MAX) errors.description = 'El mensaje es demasiado largo (máximo 2.000 caracteres).'
  return errors
}

/** Resolver un ticket exige una respuesta (la API responde 422 sin ella). */
export function validateReply(status: TicketStatus, reply: string): Errors<'reply'> {
  const text = reply.trim()
  if (status === 'resuelto' && text.length < 2) return { reply: 'Para resolver el ticket, escribe una respuesta.' }
  if (text.length > REPLY_MAX) return { reply: 'La respuesta es demasiado larga (máximo 2.000 caracteres).' }
  return {}
}

/** Color del estado en las listas. */
export const STATUS_TONE: Record<TicketStatus, 'warning' | 'info' | 'success'> = {
  abierto: 'warning',
  en_curso: 'info',
  resuelto: 'success',
}

const INBOX_FILTERS: readonly InboxFilter[] = ['abierto', 'en_curso', 'resuelto', 'todos']

/** `?estado=` de la bandeja; cualquier otro valor vuelve a "abierto" (el valor por defecto de la API). */
export function inboxFilterOf(value: unknown): InboxFilter {
  return INBOX_FILTERS.includes(value as InboxFilter) ? (value as InboxFilter) : 'abierto'
}

const dateFormatter = new Intl.DateTimeFormat('es-CL', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Santiago',
})

/** `2026-12-20T15:00:00Z` → `20 dic 2026, 12:00`. */
export const formatTicketDate = (iso: string): string => dateFormatter.format(new Date(iso)).replace(/\./g, '')

// ---------------------------------------------------------------------------------------------------------------
// Encuesta NPS: "Ahora no" la oculta 30 días en este navegador (decisión 3). Solo se guarda una fecha.

export const NPS_SNOOZE_KEY = 'dtp:nps-ahora-no'
export const NPS_SNOOZE_DAYS = 30
const DAY_MS = 86_400_000

export function npsSnoozed(storage: Pick<Storage, 'getItem'> | null, now: Date = new Date()): boolean {
  const value = storage?.getItem(NPS_SNOOZE_KEY)
  const until = value ? Date.parse(value) : Number.NaN
  return Number.isFinite(until) && until > now.getTime()
}

export function snoozeNps(storage: Pick<Storage, 'setItem'> | null, now: Date = new Date()): void {
  try {
    storage?.setItem(NPS_SNOOZE_KEY, new Date(now.getTime() + NPS_SNOOZE_DAYS * DAY_MS).toISOString())
  } catch {
    // Almacenamiento lleno o bloqueado: la tarjeta se cierra igual en esta visita.
  }
}

/** `localStorage` si el navegador lo permite (modo privado estricto puede bloquearlo). */
export function browserStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** NPS con signo: `35` → `+35`; sin respuestas, una raya. */
export const formatNps = (score: number | null): string => (score === null ? '—' : score > 0 ? `+${score}` : String(score))

/** `1` → `1 respuesta`; `0` o más de 1 → `N respuestas`. */
export const responsesLabel = (count: number): string => `${count} ${count === 1 ? 'respuesta' : 'respuestas'}`
