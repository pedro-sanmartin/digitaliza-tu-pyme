import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

/** Estados del pedido (RB-04). En la UI siempre "pedido"; en código Order. */
export type OrderStatus = 'nuevo' | 'en_preparacion' | 'despachado' | 'entregado' | 'cancelado'

/** Estados de stock (RB-03): bajo cuando stock_actual <= stock_minimo; agotado cuando stock_actual = 0. */
export type StockStatus = 'normal' | 'bajo' | 'agotado'

/** Componente de icono de @lucide/vue (D-12). */
export type IconComponent = Component

/** Ítem de navegación (`BottomNav`, `SideNav`). */
export interface NavItem {
  label: string
  icon: IconComponent
  to: RouteLocationRaw
  /**
   * Nombres de ruta que marcan este ítem como actual (p. ej. Inventario marca Productos en la barra móvil).
   * Si falta, el ítem es el actual solo en su propia ruta.
   */
  activeOn?: readonly string[]
}

export interface KpiTrend {
  direction: 'up' | 'down'
  /** Variación porcentual absoluta, p. ej. 12 para "12 %". */
  percent: number
}
