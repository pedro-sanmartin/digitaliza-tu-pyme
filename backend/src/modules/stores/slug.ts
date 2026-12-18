/**
 * Slug de la tienda (D-06, RB-06, spec 1B-1 alcance 5): minúsculas, sin tildes, guiones, 3–60
 * caracteres y sin palabras reservadas. La unicidad la garantiza el índice único de la BD.
 */

export const SLUG_MIN = 3
export const SLUG_MAX = 60
export const SLUG_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** Rutas de la app y de la plataforma que no pueden ser el enlace de una tienda. */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'admin',
  'api',
  'app',
  'assets',
  'ayuda',
  'contacto',
  'cuenta',
  'dashboard',
  'design-system',
  'digitalizatupyme',
  'docs',
  'health',
  'inventario',
  'login',
  'logout',
  'onboarding',
  'pedidos',
  'privacidad',
  'productos',
  'registro',
  'reportes',
  'soporte',
  'static',
  't',
  'terminos',
  'tienda',
  'tiendas',
  'www',
])

const FALLBACK = 'mi-tienda'

/** Texto → slug base, sin garantizar el largo mínimo ni la unicidad. */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '') // tildes y la virgulilla de la ñ (ñ → n)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Recorta a `max` caracteres sin dejar un guion al final. */
function truncate(slug: string, max: number): string {
  return slug.slice(0, max).replace(/-+$/g, '')
}

/** Slug base para un nombre de tienda: válido en formato y largo (aunque puede estar reservado u ocupado). */
export function baseSlug(name: string): string {
  const slug = truncate(slugify(name), SLUG_MAX)
  if (slug.length >= SLUG_MIN) return slug
  return slug ? `${slug}-tienda` : FALLBACK
}

/** Candidato número `n` (1 = el base; 2 = `base-2`…), respetando el largo máximo. */
export function slugCandidate(base: string, n: number): string {
  if (n <= 1) return base
  const suffix = `-${n}`
  return `${truncate(base, SLUG_MAX - suffix.length)}${suffix}`
}

export type SlugProblem = 'format' | 'reserved'

/** Valida un slug escrito a mano (4D-1): `null` si es válido. */
export function slugProblem(slug: string): SlugProblem | null {
  if (slug.length < SLUG_MIN || slug.length > SLUG_MAX || !SLUG_FORMAT.test(slug)) return 'format'
  if (RESERVED_SLUGS.has(slug)) return 'reserved'
  return null
}

export const isReservedSlug = (slug: string): boolean => RESERVED_SLUGS.has(slug)
