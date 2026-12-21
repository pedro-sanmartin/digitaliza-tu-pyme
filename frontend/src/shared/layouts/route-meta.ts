// Datos de ruta que leen los layouts (spec 0D-1). Las rutas los declaran en `meta`.
export type LayoutName = 'store' | 'focus' | 'public' | 'admin'

declare module 'vue-router' {
  interface RouteMeta {
    /** Marco de la pantalla; sin él la ruta se muestra sola (p. ej. el login). */
    layout?: LayoutName
    /** Título de la pantalla: `h1` del header y título de la pestaña. */
    title?: string
    /** Pantalla de inicio de la tienda: el header muestra la marca en vez del título. */
    home?: boolean
    /** Layout público sin contenedor: la página arma sus propias secciones a todo el ancho (landing, 1A-1). */
    fullWidth?: boolean
  }
}
