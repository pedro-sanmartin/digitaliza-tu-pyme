import { HttpError } from '../../shared/http/problem.js'
import { ONBOARDING_STATUSES, type OnboardingStatus } from './stores.schemas.js'

/**
 * Avance del onboarding (RB-05, D-22, spec 1B-1 alcance 3). El estado guarda el paso pendiente:
 * `paso_N` = falta completar el paso N; `completo` = terminó los 4.
 */

export const COMPLETED = 5

/** `paso_2` → 2 · `completo` → 5. */
export function pendingStep(status: string): number {
  const index = ONBOARDING_STATUSES.indexOf(status as OnboardingStatus)
  if (index < 0) throw new Error(`Estado de onboarding desconocido: ${status}`)
  return index + 1
}

export function statusFor(step: number): OnboardingStatus {
  const status = ONBOARDING_STATUSES[Math.min(Math.max(step, 1), COMPLETED) - 1]
  if (!status) throw new Error(`Paso fuera de rango: ${step}`)
  return status
}

/** No se puede saltar pasos: solo se guarda el pendiente o uno ya completado. */
export function assertReachable(status: string, step: number): void {
  const pending = pendingStep(status)
  if (step > pending) throw new HttpError(409, `Completa primero el paso ${pending}.`)
}

/**
 * Estado tras guardar `step`: con `complete`, avanza al siguiente si ese era el pendiente;
 * volver a un paso anterior nunca retrocede el estado.
 */
export function nextStatus(status: string, step: number, complete: boolean): OnboardingStatus {
  const pending = pendingStep(status)
  return statusFor(complete ? Math.max(pending, step + 1) : pending)
}
