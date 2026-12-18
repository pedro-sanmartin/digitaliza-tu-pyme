import { nextTick, ref, type Ref } from 'vue'
import { ApiError } from '@/app/http'
import type { Errors } from '../lib/validation'

/** Cómo se envía un paso: "Continuar" (avanza) o "Guardar y continuar después" (vuelve al dashboard). */
export type SaveMode = 'continue' | 'later'

const GENERIC_ERROR = 'Tuvimos un problema. Intenta nuevamente en unos minutos.'

/**
 * Estado común de los formularios del onboarding (spec 1B-2, alcance 2): un solo envío a la vez,
 * errores por campo (cliente y 422 de la API), aviso general para 409 / red / 5xx y foco al primer error.
 * `serverFields` traduce el campo de la API al del formulario (p. ej. `priceClp` → `price`).
 */
export function useStepForm<F extends string>(options: {
  form: Ref<HTMLElement | null>
  /** Enfoca el aviso general (FormAlert) cuando ningún campo tiene error. */
  focusAlert: () => void
  serverFields: Readonly<Record<string, F>>
}) {
  const submitting = ref<SaveMode | null>(null)
  const fieldErrors = ref<Errors<F>>({}) as Ref<Errors<F>>
  const formError = ref<string | null>(null)

  async function focusFirstError(): Promise<void> {
    await nextTick()
    const invalid = options.form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
    if (invalid) invalid.focus()
    else options.focusAlert()
  }

  function applyServerError(error: unknown): void {
    if (!(error instanceof ApiError)) {
      formError.value = GENERIC_ERROR
      return
    }
    if (error.status === 422) {
      const errors: Errors<F> = {}
      for (const [path, field] of Object.entries(options.serverFields)) {
        const message = error.fieldError(path)
        if (message) errors[field] = message
      }
      fieldErrors.value = errors
      if (Object.keys(errors).length === 0) formError.value = error.detail
      return
    }
    formError.value = error.detail
  }

  /**
   * Valida y ejecuta el guardado. Devuelve `true` si terminó bien. Con errores del cliente no llama a la API.
   */
  async function submit(mode: SaveMode, clientErrors: Errors<F>, action: () => Promise<void>): Promise<boolean> {
    if (submitting.value) return false
    formError.value = null
    fieldErrors.value = clientErrors
    if (Object.keys(clientErrors).length > 0) {
      await focusFirstError()
      return false
    }
    submitting.value = mode
    try {
      await action()
      return true
    } catch (error) {
      applyServerError(error)
      await focusFirstError()
      return false
    } finally {
      submitting.value = null
    }
  }

  function clearError(field: F): void {
    if (fieldErrors.value[field]) {
      const { [field]: _removed, ...rest } = fieldErrors.value
      fieldErrors.value = rest as Errors<F>
    }
  }

  return { submitting, fieldErrors, formError, submit, clearError }
}
