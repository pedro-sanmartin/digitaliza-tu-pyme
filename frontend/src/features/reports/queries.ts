import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { reportsApi, type ReportRequest } from './api/reports.api'

/** Reportes de ventas en TanStack Query (D-15; spec 3C-2). Los pedidos invalidan `['reports']`. */

export const REPORTS_KEY = ['reports'] as const
export const salesReportKey = (request: ReportRequest) => [...REPORTS_KEY, 'sales', request] as const

/** Se vuelve a pedir al entrar a la pantalla (alcance 9); al cambiar de período se mantiene el anterior a la vista. */
export function useSalesReport(request: MaybeRefOrGetter<ReportRequest>, enabled: MaybeRefOrGetter<boolean> = true) {
  return useQuery({
    queryKey: computed(() => salesReportKey(toValue(request))),
    queryFn: () => reportsApi.sales(toValue(request)),
    enabled: computed(() => toValue(enabled)),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  })
}
