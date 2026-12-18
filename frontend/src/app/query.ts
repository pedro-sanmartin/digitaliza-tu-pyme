import { QueryClient } from '@tanstack/vue-query'
import { ApiError } from './http/api-error'

/** Máximo de reintentos automáticos de una consulta. */
const MAX_RETRIES = 2

/** Solo vale la pena reintentar si no hubo respuesta o el servidor falló; nunca un 4xx. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES) return false
  return error instanceof ApiError && (error.kind === 'network' || error.status >= 500)
}

/** Datos remotos con TanStack Query (D-15). La caché se limpia al cerrar o perder la sesión. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 30_000, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  })
}

/** Instancia de la app: la usan Vue (plugin) y las guardias del router (spec 1B-2, alcance 7). */
export const queryClient = createQueryClient()
