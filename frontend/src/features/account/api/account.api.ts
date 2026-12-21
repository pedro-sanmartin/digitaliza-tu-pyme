import { http } from '@/app/http'
import type { User } from '@/features/auth'

/** Contratos de `/api/v1/account` (spec 4D-1; Swagger en `/api/v1/docs/`). */

/** Lo que hay que escribir para eliminar la cuenta (la API acepta mayúsculas o minúsculas). */
export const DELETE_CONFIRMATION = 'ELIMINAR'

export interface DeleteAccountInput {
  password: string
  confirmation: string
}

export const accountApi = {
  update: (name: string) => http.patch<{ user: User }>('/account/me', { name }).then(({ user }) => user),
  /** JSON con todos los datos de la cuenta (Ley 19.628); la API lo envía como adjunto `no-store`. */
  exportData: () => http.download('/account/export'),
  /** Con la contraseña incorrecta la API responde 401: es la respuesta final, no una sesión vencida (sin refresh). */
  remove: (input: DeleteAccountInput) =>
    http.request<undefined>('DELETE', '/account/me', { body: input, retryOn401: false }),
}
