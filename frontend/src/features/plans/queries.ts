import { useQuery } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { plansApi } from './api/plans.api'

/** Planes y suscripción en la caché de TanStack Query (D-15, spec 4A-1). */
export const PLANS_KEY = ['plans'] as const
export const MY_SUBSCRIPTION_KEY = ['subscriptions', 'me'] as const

/** Los planes cambian muy poco: se guardan 10 minutos. */
export function usePlans() {
  return useQuery({ queryKey: PLANS_KEY, queryFn: () => plansApi.list(), staleTime: 10 * 60_000 })
}

export function useMySubscription(enabled: MaybeRefOrGetter<boolean> = true) {
  return useQuery({
    queryKey: MY_SUBSCRIPTION_KEY,
    queryFn: () => plansApi.mine(),
    enabled: computed(() => toValue(enabled)),
  })
}
