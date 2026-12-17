import { useQueryClient } from '@tanstack/vue-query'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'

/** Cerrar sesión (spec 0C-2, alcance 7): revoca en la API, limpia store y caché, y va al login. */
export function useLogout() {
  const session = useSessionStore()
  const queryClient = useQueryClient()
  const router = useRouter()
  const loggingOut = ref(false)

  async function logout(): Promise<void> {
    if (loggingOut.value) return
    loggingOut.value = true
    try {
      // Aunque la API no responda, la sesión local se limpia igual (logout es idempotente).
      await session.logout().catch(() => undefined)
      queryClient.clear()
      await router.replace({ name: 'login' })
    } finally {
      loggingOut.value = false
    }
  }

  return { logout, loggingOut }
}
