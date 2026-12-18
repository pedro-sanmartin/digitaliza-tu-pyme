import type { LocationQuery, LocationQueryRaw } from 'vue-router'
import { PRODUCT_FILTERS, type ListParams, type ProductFilter } from '../api/catalog.api'

/** Filtros, búsqueda y página viven en la URL (spec 2A-2, alcance 1): se comparten y "Atrás" los recupera. */

export const DEFAULT_PARAMS: ListParams = { pagina: 1, buscar: '', filtro: 'todos', categoria: '' }

const first = (value: LocationQuery[string]): string => {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === 'string' ? raw : ''
}

const isFilter = (value: string): value is ProductFilter => (PRODUCT_FILTERS as readonly string[]).includes(value)

/** Lee la URL tolerando valores inválidos (un enlace editado a mano vuelve al valor por defecto). */
export function paramsFromQuery(query: LocationQuery): ListParams {
  const page = Number(first(query.pagina))
  const filter = first(query.filtro)
  const category = first(query.categoria)
  return {
    pagina: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
    buscar: first(query.buscar).trim().slice(0, 100),
    filtro: isFilter(filter) ? filter : 'todos',
    categoria: category === 'sin' || /^[1-9]\d{0,9}$/.test(category) ? category : '',
  }
}

/** URL de la pantalla: sin los valores por defecto, para que quede corta. */
export function queryFromParams(params: ListParams): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  if (params.buscar) query.buscar = params.buscar
  if (params.filtro !== 'todos') query.filtro = params.filtro
  if (params.categoria) query.categoria = params.categoria
  if (params.pagina > 1) query.pagina = String(params.pagina)
  return query
}

export const hasActiveFilters = (params: ListParams): boolean =>
  params.buscar !== '' || params.filtro !== 'todos' || params.categoria !== ''

export const FILTER_LABELS: Record<ProductFilter, string> = {
  todos: 'Todos',
  disponible: 'Disponible',
  stock_bajo: 'Stock bajo',
  agotado: 'Agotado',
  mas_vendidos: 'Más vendidos',
}
