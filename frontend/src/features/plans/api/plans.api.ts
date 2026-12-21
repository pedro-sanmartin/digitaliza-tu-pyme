import { http } from '@/app/http'

/** Contratos de `GET /api/v1/plans` y `GET /api/v1/subscriptions/me` (spec 4A-1; Swagger en `/api/v1/docs/`). */

export interface Plan {
  code: string
  name: string
  monthlyPriceClp: number
  /** `null` = sin límite. */
  productLimit: number | null
  advancedReports: boolean
}

export type PlanNotice =
  | { kind: 'expiring'; lastDay: string; daysLeft: number }
  | { kind: 'expired'; lastDay: string; planName: string }

export interface MySubscription {
  plan: Plan
  subscription: {
    status: 'activa' | 'vencida' | 'cancelada'
    startsAt: string
    /** `null` = sin término (plan gratuito o asignado por el equipo). */
    endsAt: string | null
    /** Último día de vigencia, `AAAA-MM-DD` en la hora de Chile. */
    lastDay: string | null
    daysLeft: number | null
  }
  notice: PlanNotice | null
}

export const plansApi = {
  list: async (): Promise<Plan[]> => (await http.get<{ plans: Plan[] }>('/plans', { auth: false })).plans,
  mine: (): Promise<MySubscription> => http.get<MySubscription>('/subscriptions/me'),
}
