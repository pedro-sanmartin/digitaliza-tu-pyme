import { createMemoryHistory, createRouter, type Router } from 'vue-router'

const Empty = { render: () => null }

/** Router en memoria para tests de componentes con RouterLink. */
export async function createTestRouter(initialPath = '/'): Promise<Router> {
  const router = createRouter({
    history: createMemoryHistory(),
    // El nombre de cada ruta es su segmento ('/' → 'inicio'), para probar `activeOn`.
    routes: ['/', '/productos', '/inventario', '/pedidos', '/reportes', '/cuenta'].map((path) => ({
      path,
      name: path === '/' ? 'inicio' : path.slice(1),
      component: Empty,
    })),
  })
  await router.push(initialPath)
  await router.isReady()
  return router
}
