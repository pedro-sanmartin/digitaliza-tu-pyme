import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { dashboardApi } from './api/dashboard.api'

/**
 * Resumen del dashboard (spec 2C-1, alcance 6): se consulta al entrar a Inicio. El catálogo y el
 * inventario invalidan esta clave cuando cambian.
 */
export const DASHBOARD_KEY = ['dashboard'] as const

/** `enabled`: solo con la tienda creada (sin ella la API responde 409). */
export function useDashboard(enabled: MaybeRefOrGetter<boolean> = true) {
  return useQuery({
    queryKey: DASHBOARD_KEY,
    queryFn: () => dashboardApi.get(),
    enabled: computed(() => toValue(enabled)),
    refetchOnMount: 'always',
  })
}
