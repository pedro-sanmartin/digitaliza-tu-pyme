import { useQuery } from '@tanstack/vue-query'
import type { Ref } from 'vue'
import { supportApi, type InboxFilter } from './api/support.api'

/** Consultas del soporte y la encuesta (spec 4D-1). Se limpian al cerrar sesión con la caché. */
export const MY_TICKETS_KEY = ['support', 'tickets'] as const
export const NPS_STATUS_KEY = ['nps', 'me'] as const
export const INBOX_KEY = ['admin', 'support'] as const
export const NPS_SUMMARY_KEY = ['admin', 'nps'] as const

export const useMyTickets = () => useQuery({ queryKey: MY_TICKETS_KEY, queryFn: supportApi.myTickets })

export const useNpsStatus = (enabled: Ref<boolean>) =>
  useQuery({ queryKey: NPS_STATUS_KEY, queryFn: supportApi.npsStatus, enabled })

export const useInbox = (filter: Ref<InboxFilter>) =>
  useQuery({ queryKey: [...INBOX_KEY, filter], queryFn: () => supportApi.inbox(filter.value) })

export const useNpsSummary = () => useQuery({ queryKey: NPS_SUMMARY_KEY, queryFn: supportApi.npsSummary })
