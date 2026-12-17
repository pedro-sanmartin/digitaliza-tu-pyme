<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { CircleAlert, UserPlus } from '@lucide/vue'
import { ApiError } from '@/app/http/api-error'
import { AppButton, InputField } from '@/shared/ui'
import { useSessionStore } from '@/stores/session'

/**
 * Registro de la landing (spec 1A-1, alcance 2). La casilla de consentimiento es obligatoria (RB-08,
 * D-23) y el servidor la exige igual; al crear la cuenta la sesión queda iniciada y sigue el onboarding.
 */
type Field = 'name' | 'email' | 'password' | 'acceptPrivacy'

const PASSWORD_MIN_CHARS = 8
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const GENERIC_ERROR = 'Tuvimos un problema. Intenta nuevamente en unos minutos.'

const session = useSessionStore()
const router = useRouter()

const name = ref('')
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const accepted = ref(false)
const submitting = ref(false)
const fieldErrors = ref<Partial<Record<Field, string>>>({})
const formError = ref<string | null>(null)

const form = useTemplateRef<HTMLFormElement>('form')
const errorBox = useTemplateRef<HTMLElement>('errorBox')

// Al marcar la casilla, su error ya no aplica.
watch(accepted, (value) => {
  if (value) delete fieldErrors.value.acceptPrivacy
})

/** La casilla se describe con su error o, mientras no esté marcada, con la pista del botón deshabilitado. */
const consentDescribedBy = computed(() => {
  if (fieldErrors.value.acceptPrivacy) return 'consent-error'
  return accepted.value ? undefined : 'consent-hint'
})

function validate(): boolean {
  const errors: Partial<Record<Field, string>> = {}
  if (name.value.trim().length < 2) errors.name = 'Ingresa tu nombre.'
  const trimmedEmail = email.value.trim()
  if (!trimmedEmail) errors.email = 'Ingresa tu correo.'
  else if (!EMAIL_FORMAT.test(trimmedEmail)) errors.email = 'Ingresa un correo válido.'
  if (!password.value) errors.password = 'Crea una contraseña.'
  else if ([...password.value].length < PASSWORD_MIN_CHARS) {
    errors.password = `Debe tener al menos ${PASSWORD_MIN_CHARS} caracteres.`
  }
  if (!accepted.value) errors.acceptPrivacy = 'Debes aceptar los Términos y la Política de privacidad.'
  fieldErrors.value = errors
  return Object.keys(errors).length === 0
}

/** Lleva el foco al primer campo con error (o al aviso general) para que se anuncie y se corrija. */
async function focusFirstError(): Promise<void> {
  await nextTick()
  const invalid = form.value?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
  if (invalid) invalid.focus()
  else errorBox.value?.focus()
}

function applyServerError(error: unknown): void {
  if (!(error instanceof ApiError)) {
    formError.value = GENERIC_ERROR
    return
  }
  if (error.status === 422) {
    const errors: Partial<Record<Field, string>> = {}
    for (const field of ['name', 'email', 'password', 'acceptPrivacy'] as const) {
      const message = error.fieldError(field)
      if (message) errors[field] = message
    }
    fieldErrors.value = errors
    if (Object.keys(errors).length === 0) formError.value = error.detail
    return
  }
  // 409: el correo ya tiene cuenta (mensaje de 0C-1, con la salida "Inicia sesión").
  if (error.status === 409) {
    fieldErrors.value = { email: error.detail }
    return
  }
  // 429: límite de registros, con el tiempo que informa la API · red y 5xx: mensajes genéricos.
  formError.value = error.detail
}

async function onSubmit(): Promise<void> {
  if (submitting.value) return
  formError.value = null
  if (!validate()) {
    await focusFirstError()
    return
  }
  submitting.value = true
  try {
    await session.register({
      name: name.value.trim(),
      email: email.value.trim(),
      password: password.value,
      acceptPrivacy: true,
    })
    await router.replace('/onboarding')
  } catch (error) {
    applyServerError(error)
    await focusFirstError()
  } finally {
    submitting.value = false
  }
}

const legalLink =
  'font-label text-label-md text-primary underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-primary'
</script>

<template>
  <div class="flex flex-col gap-gutter-md">
    <div
      v-if="formError"
      ref="errorBox"
      role="alert"
      tabindex="-1"
      class="flex items-start gap-gutter-sm rounded-md border border-error bg-surface p-gutter-md font-body text-body-sm text-error focus-visible:outline-2 focus-visible:outline-error"
    >
      <CircleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <span>{{ formError }}</span>
    </div>

    <form ref="form" class="flex flex-col gap-gutter-md" novalidate aria-label="Crear cuenta" @submit.prevent="onSubmit">
      <InputField
        v-model="name"
        label="Tu nombre"
        name="name"
        autocomplete="name"
        required
        :error="fieldErrors.name"
      />
      <InputField
        v-model="email"
        label="Correo electrónico"
        type="email"
        name="email"
        autocomplete="email"
        inputmode="email"
        placeholder="tu@negocio.cl"
        required
        :error="fieldErrors.email"
      />
      <div class="flex flex-col gap-gutter-sm">
        <InputField
          v-model="password"
          label="Contraseña"
          :type="showPassword ? 'text' : 'password'"
          name="password"
          autocomplete="new-password"
          placeholder="Crea una contraseña"
          hint="Al menos 8 caracteres. Evita contraseñas comunes o tu correo."
          required
          :error="fieldErrors.password"
        />
        <label class="inline-flex min-h-11 cursor-pointer items-center gap-gutter-sm self-start font-body text-body-sm text-on-surface-variant">
          <input v-model="showPassword" type="checkbox" class="size-5 accent-primary" />
          Mostrar contraseña
        </label>
      </div>

      <div class="flex flex-col gap-gutter-xs">
        <div class="flex items-start gap-gutter-sm">
          <!-- La casilla y su texto con enlaces: el área táctil es la etiqueta completa (≥ 44 px). -->
          <input
            id="accept-privacy"
            v-model="accepted"
            type="checkbox"
            name="acceptPrivacy"
            required
            class="mt-3 size-5 shrink-0 cursor-pointer accent-primary"
            :aria-invalid="fieldErrors.acceptPrivacy ? 'true' : undefined"
            :aria-describedby="consentDescribedBy"
          />
          <label for="accept-privacy" class="min-h-11 cursor-pointer py-2.5 font-body text-body-sm text-on-surface">
            Acepto los
            <a href="/terminos" target="_blank" rel="noopener" :class="legalLink">
              Términos<span class="sr-only"> (se abre en otra pestaña)</span>
            </a>
            y la
            <a href="/privacidad" target="_blank" rel="noopener" :class="legalLink">
              Política de privacidad<span class="sr-only"> (se abre en otra pestaña)</span>
            </a>
          </label>
        </div>
        <p v-if="fieldErrors.acceptPrivacy" id="consent-error" class="font-body text-body-sm text-error">
          {{ fieldErrors.acceptPrivacy }}
        </p>
        <p v-else-if="!accepted" id="consent-hint" class="font-body text-body-sm text-on-surface-variant">
          Acepta los Términos y la Política de privacidad para continuar.
        </p>
      </div>

      <AppButton
        type="submit"
        size="lg"
        block
        :icon="UserPlus"
        :loading="submitting"
        :disabled="!accepted"
        :aria-describedby="accepted ? undefined : 'consent-hint'"
      >
        {{ submitting ? 'Creando tu cuenta…' : 'Registrarme gratis' }}
      </AppButton>
    </form>
  </div>
</template>
