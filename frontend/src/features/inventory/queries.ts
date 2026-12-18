import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/vue-query'
import { inventoryApi, type InventoryParams } from './api/inventory.api'

/** Caché del inventario en TanStack Query (D-15; spec 2B-2, alcance 9). */

export const INVENTORY_KEY = ['inventory'] as const
export const inventoryListKey = (params: InventoryParams) => [...INVENTORY_KEY, 'list', params] as const
export const INVENTORY_ALERTS_KEY = [...INVENTORY_KEY, 'alerts'] as const
export const movementsKey = (productId: string) => [...INVENTORY_KEY, 'movements', productId] as const

/** La campana se consulta cada 60 s mientras la pestaña está visible (decisión 4.a). */
export const ALERTS_REFRESH_MS = 60_000

export function useInventoryList(params: MaybeRefOrGetter<InventoryParams>) {
  return useQuery({
    queryKey: computed(() => inventoryListKey(toValue(params))),
    queryFn: () => inventoryApi.list(toValue(params)),
    placeholderData: keepPreviousData,
  })
}

/** `enabled`: solo con la tienda creada (sin ella la API responde 409). */
export function useInventoryAlerts(enabled: MaybeRefOrGetter<boolean> = true) {
  return useQuery({
    queryKey: INVENTORY_ALERTS_KEY,
    enabled: computed(() => toValue(enabled)),
    queryFn: () => inventoryApi.alerts(),
    refetchInterval: ALERTS_REFRESH_MS,
    refetchIntervalInBackground: false,
    retry: false,
  })
}

export function useMovements(productId: MaybeRefOrGetter<string | null>) {
  return useQuery({
    queryKey: computed(() => movementsKey(toValue(productId) ?? '')),
    queryFn: () => inventoryApi.movements(toValue(productId) ?? ''),
    enabled: computed(() => toValue(productId) !== null),
  })
}

/**
 * Después de reponer, corregir o cambiar el mínimo: la lista, los contadores, la campana, el
 * historial, el catálogo (que también muestra el estado del stock) y el dashboard.
 */
export async function invalidateInventory(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: INVENTORY_KEY }),
    queryClient.invalidateQueries({ queryKey: ['catalog'] }),
    queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
  ])
}
