import { createMemoryHistory, createRouter, type Router } from 'vue-router'

const Empty = { render: () => null }

/** Router en memoria para tests de componentes con RouterLink. */
export async function createTestRouter(initialPath = '/'): Promise<Router> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/productos', '/pedidos', '/reportes'].map((path) => ({ path, component: Empty })),
  })
  await router.push(initialPath)
  await router.isReady()
  return router
}
