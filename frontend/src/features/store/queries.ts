import { useQuery, type QueryClient } from '@tanstack/vue-query'
import { storeApi, type Store } from './api/store.api'

/** La tienda de la sesión en la caché de TanStack Query (D-15). Se limpia al cerrar sesión. */
export const MY_STORE_KEY = ['store', 'me'] as const

export const myStoreQuery = {
  queryKey: MY_STORE_KEY,
  queryFn: () => storeApi.mine(),
}

export function useMyStore() {
  return useQuery(myStoreQuery)
}

/** Guarda en la caché la tienda que devolvió una mutación (todas responden la tienda actualizada). */
export function setMyStore(queryClient: QueryClient, store: Store): void {
  queryClient.setQueryData(MY_STORE_KEY, store)
}

/** Estado de la tienda para las guardias: sin tienda, a medias o lista. */
export type StoreSetup = 'none' | 'in_progress' | 'complete'

export const setupOf = (store: Store | null): StoreSetup => {
  if (!store) return 'none'
  return store.onboardingStatus === 'completo' ? 'complete' : 'in_progress'
}

/** Consulta (o reutiliza de la caché) la tienda; ante un error de red o del servidor devuelve `null`. */
export async function fetchStoreSetup(queryClient: QueryClient): Promise<StoreSetup | null> {
  try {
    return setupOf(await queryClient.fetchQuery({ ...myStoreQuery, staleTime: 30_000 }))
  } catch {
    return null
  }
}
