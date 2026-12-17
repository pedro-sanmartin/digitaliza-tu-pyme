import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { ApiError } from '@/app/http/api-error'
import { authApi, type AuthResponse, type Credentials, type RegisterInput, type User } from '@/features/auth/api/auth.api'

export type SessionStatus = 'unknown' | 'authenticated' | 'anonymous'

/**
 * Sesión solo en memoria (STACK §7): el access token nunca va a localStorage ni sessionStorage.
 * Al recargar, `restore()` la recupera con la cookie HttpOnly de refresh.
 */
export const useSessionStore = defineStore('session', () => {
  const user = ref<User | null>(null)
  const accessToken = ref<string | null>(null)
  const status = ref<SessionStatus>('unknown')

  const isAuthenticated = computed(() => status.value === 'authenticated')

  /** Refresh en curso: todas las peticiones con 401 simultáneas esperan esta misma promesa. */
  let pendingRefresh: Promise<boolean> | null = null

  function setSession(response: AuthResponse): void {
    user.value = response.user
    accessToken.value = response.accessToken
    status.value = 'authenticated'
  }

  function clear(): void {
    user.value = null
    accessToken.value = null
    status.value = 'anonymous'
  }

  async function login(credentials: Credentials): Promise<void> {
    setSession(await authApi.login(credentials))
  }

  /** Crea la cuenta y deja la sesión iniciada (la API responde como el login). */
  async function register(input: RegisterInput): Promise<void> {
    setSession(await authApi.register(input))
  }

  /** Renueva la sesión; `false` si la API la rechazó (vencida, revocada o sin cookie). */
  function refresh(): Promise<boolean> {
    pendingRefresh ??= authApi
      .refresh()
      .then(
        (response) => {
          setSession(response)
          return true
        },
        (error: unknown) => {
          if (error instanceof ApiError && error.kind === 'http' && error.status < 500) {
            clear()
            return false
          }
          throw error
        },
      )
      .finally(() => {
        pendingRefresh = null
      })
    return pendingRefresh
  }

  /** Primera navegación: recupera la sesión si existe la cookie. Sin conexión, queda anónima. */
  async function restore(): Promise<void> {
    if (status.value !== 'unknown') return
    try {
      await refresh()
    } catch {
      clear()
    }
  }

  async function logout(): Promise<void> {
    try {
      await authApi.logout()
    } finally {
      clear()
    }
  }

  return { user, accessToken, status, isAuthenticated, register, login, refresh, restore, logout, clear }
})
