import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'
import { DEMO_STORE } from '../demo/demo-data.js'
import { PILOT_EMAIL_DOMAIN } from './pilot-data.js'

/**
 * KPIs del entregable calculados desde la BD (spec 5B-1, alcance 7): `npm run kpis`.
 * Sirven igual con tiendas reales: por defecto miden todas las tiendas activas, salvo la demo de Doña Rosa;
 * con `scope: 'piloto'`, solo las 20 de ejemplo.
 */

export const KPI_GOALS = { activationRate: 60, conversionRate: 10, nps: 40 } as const

export type KpiScope = 'todas' | 'piloto'

export interface KpiReport {
  scope: KpiScope
  measuredAt: Date
  stores: number
  /** D-22: los 4 pasos del onboarding completos y al menos 1 producto publicado. */
  activated: number
  activationRate: number | null
  /** Tiendas con un plan pagado vigente (suscripción activa, de precio > 0 y con término futuro). */
  paid: number
  conversionRate: number | null
  /** Última respuesta de cada usuario: promotores 9–10, pasivos 7–8, detractores 0–6. */
  nps: { responses: number; promoters: number; passives: number; detractors: number; score: number | null }
}

/** Porcentaje con un decimal; `null` si no hay base. */
const percent = (part: number, total: number): number | null => (total === 0 ? null : Math.round((part / total) * 1000) / 10)

export async function computeKpis(db: PrismaClient, options: { now: Date; scope?: KpiScope }): Promise<KpiReport> {
  const scope = options.scope ?? 'todas'
  const { now } = options
  const inScope: Prisma.StoreWhereInput = {
    active: true,
    slug: { not: DEMO_STORE.slug },
    user: { role: 'admin_tienda', ...(scope === 'piloto' && { email: { endsWith: `@${PILOT_EMAIL_DOMAIN}` } }) },
  }

  const [stores, activated, paid, surveys] = await Promise.all([
    db.store.count({ where: inScope }),
    db.store.count({ where: { ...inScope, onboardingStatus: 'completo', products: { some: { published: true } } } }),
    db.store.count({
      where: {
        ...inScope,
        subscriptions: { some: { status: 'activa', endsAt: { gt: now }, plan: { monthlyPriceClp: { gt: 0 } } } },
      },
    }),
    db.npsSurvey.findMany({
      where: { store: inScope, createdAt: { lte: now } },
      orderBy: [{ userId: 'asc' }, { createdAt: 'desc' }],
      distinct: ['userId'],
      select: { score: true },
    }),
  ])

  const promoters = surveys.filter((survey) => survey.score >= 9).length
  const detractors = surveys.filter((survey) => survey.score <= 6).length
  const responses = surveys.length
  return {
    scope,
    measuredAt: now,
    stores,
    activated,
    activationRate: percent(activated, stores),
    paid,
    conversionRate: percent(paid, stores),
    nps: {
      responses,
      promoters,
      passives: responses - promoters - detractors,
      detractors,
      score: responses === 0 ? null : Math.round(((promoters - detractors) / responses) * 100),
    },
  }
}

const show = (value: number | null, suffix = ''): string => (value === null ? 'sin datos' : `${String(value).replace('.', ',')}${suffix}`)
const verdict = (value: number | null, goal: number, strict: boolean): string => {
  if (value === null) return 'sin datos'
  return (strict ? value > goal : value >= goal) ? 'cumple' : 'no cumple'
}

/** El informe en texto, como lo imprime `npm run kpis`. */
export function formatKpis(report: KpiReport): string {
  const { nps } = report
  return [
    `KPIs · ${report.scope === 'piloto' ? 'solo las 20 tiendas de ejemplo (@piloto.example)' : 'todas las tiendas activas, sin la demo'}`,
    `Medido: ${report.measuredAt.toISOString()} · tiendas: ${report.stores}`,
    '',
    `Activación (D-22):     ${show(report.activationRate, ' %')} (${report.activated} de ${report.stores}) · meta ≥ ${KPI_GOALS.activationRate} % · ${verdict(report.activationRate, KPI_GOALS.activationRate, false)}`,
    `Conversión freemium:   ${show(report.conversionRate, ' %')} (${report.paid} de ${report.stores}) · meta ≥ ${KPI_GOALS.conversionRate} % · ${verdict(report.conversionRate, KPI_GOALS.conversionRate, false)}`,
    `NPS:                   ${show(nps.score)} (${nps.responses} respuestas: ${nps.promoters} promotores, ${nps.passives} pasivos, ${nps.detractors} detractores) · meta > ${KPI_GOALS.nps} · ${verdict(nps.score, KPI_GOALS.nps, true)}`,
  ].join('\n')
}
