import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/vue-query'
import { MY_STORE_KEY } from '@/features/store'
import { catalogApi, type ListParams } from './api/catalog.api'

/** Caché del catálogo en TanStack Query (D-15; spec 2A-2, alcance 10). */

export const CATALOG_KEY = ['catalog'] as const
export const productListKey = (params: ListParams) => [...CATALOG_KEY, 'products', params] as const
export const productKey = (id: string) => [...CATALOG_KEY, 'product', id] as const
export const CATEGORIES_KEY = [...CATALOG_KEY, 'categories'] as const

/** Lista por parámetros. Mientras llega la nueva página o búsqueda se mantiene la anterior (sin parpadeo). */
export function useProductList(params: MaybeRefOrGetter<ListParams>) {
  return useQuery({
    queryKey: computed(() => productListKey(toValue(params))),
    queryFn: () => catalogApi.list(toValue(params)),
    placeholderData: keepPreviousData,
  })
}

export function useProduct(id: MaybeRefOrGetter<string | null>) {
  return useQuery({
    queryKey: computed(() => productKey(toValue(id) ?? '')),
    queryFn: () => catalogApi.get(toValue(id) ?? ''),
    enabled: computed(() => toValue(id) !== null),
    retry: false,
  })
}

export function useCategories() {
  return useQuery({ queryKey: CATEGORIES_KEY, queryFn: () => catalogApi.categories() })
}

/**
 * Después de crear, editar o borrar: lista, detalle, categorías, la tienda (`products.total`) y el
 * inventario con su campana (un producto nuevo o borrado cambia los contadores, spec 2B-2) y el
 * dashboard (spec 2C-1).
 */
export async function invalidateCatalog(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: CATALOG_KEY }),
    queryClient.invalidateQueries({ queryKey: MY_STORE_KEY }),
    queryClient.invalidateQueries({ queryKey: ['inventory'] }),
    queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
  ])
}
