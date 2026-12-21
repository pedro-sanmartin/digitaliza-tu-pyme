<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Save } from '@lucide/vue'
import { authApi } from '@/features/auth'
import { FormAlert, useStepForm } from '@/features/onboarding'
import { AppButton, AppCard, ErrorState, InputField, SkeletonBlock } from '@/shared/ui'
import { useSessionStore } from '@/stores/session'
import { accountApi } from '../api/account.api'

/** "Tus datos" (spec 4D-1, alcance 7): el nombre se edita; el correo es el de inicio de sesión y no cambia. */
const NAME_MAX = 120
const ME_KEY = ['auth', 'me'] as const

const session = useSessionStore()
const queryClient = useQueryClient()
const me = useQuery({ queryKey: ME_KEY, queryFn: authApi.me })

const name = ref('')
const saved = ref(false)
watch(
  () => me.data.value?.user.name,
  (value) => {
    if (value !== undefined && name.value.trim() !== value) name.value = value
  },
  { immediate: true },
)
watch(name, () => {
  saved.value = false
  clearError('name')
})

const formEl = useTemplateRef<HTMLElement>('formEl')
const alertEl = useTemplateRef<InstanceType<typeof FormAlert>>('alertEl')
const { submitting, fieldErrors, formError, submit, clearError } = useStepForm<'name'>({
  form: formEl,
  focusAlert: () => alertEl.value?.focus(),
  serverFields: { name: 'name' },
})

async function save(): Promise<void> {
  const value = name.value.trim()
  const errors = value.length < 2 ? { name: 'Ingresa tu nombre.' } : value.length > NAME_MAX ? { name: 'El nombre es demasiado largo.' } : {}
  const ok = await submit('continue', errors, async () => {
    const user = await accountApi.update(value)
    queryClient.setQueryData(ME_KEY, { user })
    // El saludo del Inicio usa el usuario de la sesión.
    if (session.user) session.user = { ...session.user, name: user.name }
  })
  saved.value = ok
}
</script>

<template>
  <AppCard as="section" padding="lg" aria-labelledby="cuenta-datos" class="flex flex-col gap-gutter-md">
    <h2 id="cuenta-datos" class="font-headline text-title-lg text-on-surface">Tus datos</h2>
    <SkeletonBlock v-if="me.isPending.value" :lines="2" label="Cargando tus datos…" />
    <ErrorState v-else-if="me.isError.value" :retrying="me.isFetching.value" @retry="me.refetch()" />
    <template v-else-if="me.data.value">
      <FormAlert v-if="formError" ref="alertEl" :message="formError" />
      <form ref="formEl" class="flex flex-col gap-gutter-md" novalidate aria-label="Tus datos" @submit.prevent="save">
        <div class="grid gap-gutter-md sm:grid-cols-2">
          <InputField
            v-model="name"
            label="Nombre"
            name="name"
            autocomplete="name"
            :maxlength="NAME_MAX"
            required
            :error="fieldErrors.name"
          />
          <dl class="flex min-w-0 flex-col gap-gutter-xs">
            <dt class="font-label text-label-md text-on-surface">Correo</dt>
            <dd class="flex min-h-11 items-center font-body break-all text-body-lg text-on-surface">{{ me.data.value.user.email }}</dd>
            <dd class="font-body text-body-sm text-on-surface-variant">Es tu usuario para iniciar sesión; no se puede cambiar.</dd>
          </dl>
        </div>
        <div class="flex flex-wrap items-center gap-gutter-md">
          <AppButton type="submit" variant="secondary" :icon="Save" :loading="submitting !== null">Guardar mis datos</AppButton>
          <p v-if="saved" role="status" class="font-body text-body-sm text-on-surface-variant">Guardamos tus datos.</p>
        </div>
      </form>
    </template>
  </AppCard>
</template>
