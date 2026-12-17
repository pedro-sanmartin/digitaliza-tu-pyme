<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CircleAlert, Info, LogIn } from '@lucide/vue'
import { ApiError } from '@/app/http/api-error'
import { HOME_BY_ROLE, safeRedirect } from '@/app/router/guards'
import { AppButton, AppCard, AppLogo, InputField } from '@/shared/ui'
import { useSessionStore } from '@/stores/session'

/** Pantalla de login (spec 0C-2, alcance 6; decisión 1.a: tarjeta centrada). */

const session = useSessionStore()
const route = useRoute()
const router = useRouter()

const email = ref('')
const password = ref('')
const showPassword = ref(false)
const submitting = ref(false)
const fieldErrors = ref<{ email?: string; password?: string }>({})
const formError = ref<string | null>(null)

const form = useTemplateRef<HTMLFormElement>('form')
const errorBox = useTemplateRef<HTMLElement>('errorBox')

const sessionExpired = computed(() => route.query.expired === '1')

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate(): boolean {
  const errors: { email?: string; password?: string } = {}
  const trimmed = email.value.trim()
  if (!trimmed) errors.email = 'Ingresa tu correo.'
  else if (!EMAIL_FORMAT.test(trimmed)) errors.email = 'Ingresa un correo válido.'
  if (!password.value) errors.password = 'Ingresa tu contraseña.'
  fieldErrors.value = errors
  return !errors.email && !errors.password
}

/** Lleva el foco al primer campo con error (o al aviso general) para que se anuncie y se corrija. */
async function focusFirstError(): Promise<void> {
  await nextTick()
  const invalid = form.value?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
  if (invalid) invalid.focus()
  else errorBox.value?.focus()
}

function messageFor(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Tuvimos un problema. Intenta nuevamente en unos minutos.'
  // 401: credenciales · 429: bloqueo o límite, con los minutos que informa la API · red y 5xx: genéricos.
  return error.detail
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
    await session.login({ email: email.value.trim(), password: password.value })
    const home = session.user ? HOME_BY_ROLE[session.user.role] : '/'
    await router.replace(safeRedirect(route.query.redirect) ?? home)
  } catch (error) {
    if (error instanceof ApiError && error.status === 422) {
      fieldErrors.value = { email: error.fieldError('email'), password: error.fieldError('password') }
      if (!fieldErrors.value.email && !fieldErrors.value.password) formError.value = error.detail
    } else {
      formError.value = messageFor(error)
    }
    password.value = ''
    await focusFirstError()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="flex min-h-dvh flex-col items-center justify-center gap-gutter-lg bg-surface-container px-page-margin py-section-sm">
    <RouterLink
      to="/"
      class="rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
    >
      <AppLogo size="lg" />
    </RouterLink>

    <AppCard as="section" padding="lg" class="w-full max-w-md" aria-labelledby="login-title">
      <div class="flex flex-col gap-gutter-xs">
        <h1 id="login-title" class="font-headline text-headline-md text-on-surface">Inicia sesión</h1>
        <p class="font-body text-body-md text-on-surface-variant">Entra para administrar tu tienda.</p>
      </div>

      <p
        v-if="sessionExpired && !formError"
        role="status"
        class="flex items-start gap-gutter-sm rounded-md bg-accent p-gutter-md font-body text-body-sm text-on-accent"
      >
        <Info class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span>Tu sesión expiró. Vuelve a iniciar sesión.</span>
      </p>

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

      <form ref="form" class="flex flex-col gap-gutter-md" novalidate @submit.prevent="onSubmit">
        <InputField
          v-model="email"
          label="Correo"
          type="email"
          name="email"
          autocomplete="email"
          inputmode="email"
          placeholder="tucorreo@ejemplo.cl"
          required
          :error="fieldErrors.email"
        />
        <div class="flex flex-col gap-gutter-sm">
          <InputField
            v-model="password"
            label="Contraseña"
            :type="showPassword ? 'text' : 'password'"
            name="password"
            autocomplete="current-password"
            required
            :error="fieldErrors.password"
          />
          <label class="inline-flex min-h-11 cursor-pointer items-center gap-gutter-sm self-start font-body text-body-sm text-on-surface-variant">
            <input v-model="showPassword" type="checkbox" class="size-5 accent-primary" />
            Mostrar contraseña
          </label>
        </div>

        <AppButton type="submit" size="lg" block :icon="LogIn" :loading="submitting">Iniciar sesión</AppButton>
      </form>

      <p class="text-center font-body text-body-sm text-on-surface-variant">
        ¿No tienes cuenta?
        <RouterLink
          :to="{ path: '/', hash: '#registro' }"
          class="font-label text-label-md text-primary underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-primary"
        >
          Crea tu tienda gratis
        </RouterLink>
      </p>
    </AppCard>
  </main>
</template>
