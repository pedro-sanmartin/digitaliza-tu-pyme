import { VueQueryPlugin } from '@tanstack/vue-query'
import { createApp } from 'vue'
import App from './App.vue'
import { consent } from './app/consent'
import { onSessionExpired } from './app/http'
import { initSentry } from './app/observability'
import { queryClient } from './app/query'
import router from './app/router'
import pinia from './stores'
import { useSessionStore } from './stores/session'
import './assets/main.css'

const app = createApp(App)

app.use(pinia)
app.use(VueQueryPlugin, { queryClient })
app.use(router)

// Sesión vencida a mitad de uso (decisión 3.a de 0C-2): limpiar y volver al login con aviso.
onSessionExpired(() => {
  useSessionStore().clear()
  queryClient.clear()
  const current = router.currentRoute.value
  if (current.meta.requiresAuth) {
    void router.replace({ name: 'login', query: { redirect: current.fullPath, expired: '1' } })
  }
})

// Spec 5B-1: Sentry solo con DSN (se descarga aparte) y GA4 solo tras aceptar las cookies.
void initSentry(app, import.meta.env)
consent.start(router)

app.mount('#app')
