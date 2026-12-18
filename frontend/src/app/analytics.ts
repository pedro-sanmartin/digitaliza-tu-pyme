/**
 * Eventos de embudo (STACK §9: GA4 solo con consentimiento del banner de cookies).
 * Spec 1B-2, decisión 5: las pantallas ya llaman a `track()`, pero hasta 5B-1 (banner + GA4) no hay
 * destino y no se envía nada. Los parámetros nunca llevan datos personales.
 */

export interface AnalyticsEvents {
  onboarding_step: { step: 1 | 2 | 3 | 4 }
  onboarding_complete: Record<string, never>
}

export type AnalyticsEvent = keyof AnalyticsEvents
export type AnalyticsSink = <E extends AnalyticsEvent>(event: E, params: AnalyticsEvents[E]) => void

let sink: AnalyticsSink | null = null

/** 5B-1 registra aquí el envío a GA4 cuando la persona acepte las cookies (y lo quita si las rechaza). */
export function setAnalyticsSink(next: AnalyticsSink | null): void {
  sink = next
}

export function track<E extends AnalyticsEvent>(event: E, params: AnalyticsEvents[E]): void {
  sink?.(event, params)
}
