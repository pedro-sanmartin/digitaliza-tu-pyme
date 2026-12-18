import { useSessionStore } from '@/stores/session'
import { createHttpClient } from './client'

export { ApiError, type FieldError } from './api-error'
export type { DownloadedFile, HttpClient, RequestOptions } from './client'

/** Base de la API. Local y Vercel usan el mismo origen (`/api/v1`, D-24 y decisión 5.a de 0C-2). */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'

let sessionExpiredHandler: () => void = () => {}

/** `main.ts` registra qué hacer cuando la sesión no se puede renovar (limpiar y llevar al login). */
export function onSessionExpired(handler: () => void): void {
  sessionExpiredHandler = handler
}

/** Cliente único de la app. El store se resuelve al usarlo (Pinia ya está activo). */
export const http = createHttpClient({
  baseUrl: API_BASE_URL,
  getAccessToken: () => useSessionStore().accessToken,
  refreshSession: () => useSessionStore().refresh(),
  onSessionExpired: () => sessionExpiredHandler(),
})
