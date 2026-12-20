import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/vue-query'
import { ordersApi, type OrderParams } from './api/orders.api'

/** Caché de los pedidos en TanStack Query (D-15; spec 3A-2). */

export const ORDERS_KEY = ['orders'] as const
export const orderListKey = (params: OrderParams) => [...ORDERS_KEY, 'list', params] as const
export const orderKey = (id: string) => [...ORDERS_KEY, 'detail', id] as const

export function useOrderList(params: MaybeRefOrGetter<OrderParams>) {
  return useQuery({
    queryKey: computed(() => orderListKey(toValue(params))),
    queryFn: () => ordersApi.list(toValue(params)),
    placeholderData: keepPreviousData,
  })
}

export function useOrder(id: MaybeRefOrGetter<string | null>) {
  return useQuery({
    queryKey: computed(() => orderKey(toValue(id) ?? '')),
    queryFn: () => ordersApi.get(toValue(id) ?? ''),
    enabled: computed(() => toValue(id) !== null),
    retry: false,
  })
}

/**
 * Después de un cambio de estado o un pedido nuevo: los pedidos, el Inicio y, como despachar
 * descuenta stock, el inventario (con su campana) y el catálogo. También los reportes (spec 3C-2).
 */
export async function invalidateOrders(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ORDERS_KEY }),
    queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    queryClient.invalidateQueries({ queryKey: ['inventory'] }),
    queryClient.invalidateQueries({ queryKey: ['catalog'] }),
    queryClient.invalidateQueries({ queryKey: ['reports'] }),
  ])
}
