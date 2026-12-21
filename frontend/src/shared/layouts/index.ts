// Layouts de la app (spec 0D-1). Reciben la navegación y la sesión por props: no conocen el dominio.
import './route-meta'

export { default as StoreLayout } from './StoreLayout.vue'
export { default as FocusLayout } from './FocusLayout.vue'
export { default as PublicLayout } from './PublicLayout.vue'
export { default as AdminLayout } from './AdminLayout.vue'
export { default as HeaderActions } from './HeaderActions.vue'
export { default as PublicFooter } from './PublicFooter.vue'
export { default as SkipLink } from './SkipLink.vue'
export type { LayoutName } from './route-meta'
export type { PublicFooterLinks } from './types'
