<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { useRouter } from 'vue-router'
import { Trash2 } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { AppButton, AppDialog, InputField } from '@/shared/ui'
import { useSessionStore } from '@/stores/session'
import { accountApi, DELETE_CONFIRMATION } from '../api/account.api'

/**
 * Eliminar la cuenta (spec 4D-1, alcance 7; Ley 19.628). Pide la contraseña y escribir ELIMINAR. Al terminar
 * limpia la sesión y la caché y lleva a la landing con el aviso "Tu cuenta fue eliminada".
 */
const open = defineModel<boolean>('open', { default: false })

const session = useSessionStore()
const queryClient = useQueryClient()
const router = useRouter()

const password = ref('')
const confirmation = ref('')
const working = ref(false)
const errors = ref<{ password?: string; confirmation?: string; form?: string }>({})

const confirmed = computed(() => confirmation.value.trim().toUpperCase() === DELETE_CONFIRMATION)

watch(open, (value) => {
  if (value) {
    password.value = ''
    confirmation.value = ''
    errors.value = {}
  }
})
watch(password, () => (errors.value = { ...errors.value, password: undefined, form: undefined }))
watch(confirmation, () => (errors.value = { ...errors.value, confirmation: undefined, form: undefined }))

async function remove(): Promise<void> {
  if (working.value) return
  const found: typeof errors.value = {}
  if (!password.value) found.password = 'Ingresa tu contraseña.'
  if (!confirmed.value) found.confirmation = `Escribe ${DELETE_CONFIRMATION} para confirmar.`
  errors.value = found
  if (Object.keys(found).length > 0) return

  working.value = true
  try {
    await accountApi.remove({ password: password.value, confirmation: confirmation.value })
    open.value = false
    session.clear()
    queryClient.clear()
    await router.replace({ name: 'landing', query: { cuenta: 'eliminada' } })
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) errors.value = { password: cause.detail }
    else errors.value = { form: cause instanceof ApiError ? cause.detail : 'Tuvimos un problema. Intenta nuevamente.' }
  } finally {
    working.value = false
  }
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    title="¿Eliminar tu cuenta?"
    description="Borraremos tus datos personales y los de tus clientes, y tu vitrina dejará de existir. Las ventas quedan sin nombres para la contabilidad. No se puede deshacer."
  >
    <form id="delete-account-form" class="flex flex-col gap-gutter-md" novalidate @submit.prevent="remove">
      <InputField
        v-model="password"
        label="Tu contraseña"
        type="password"
        name="password"
        autocomplete="current-password"
        required
        :error="errors.password"
      />
      <InputField
        v-model="confirmation"
        :label="`Escribe ${DELETE_CONFIRMATION} para confirmar`"
        name="confirmation"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        required
        :error="errors.confirmation"
      />
      <p v-if="errors.form" role="alert" class="font-body text-body-sm text-error">{{ errors.form }}</p>
    </form>
    <template #actions>
      <AppButton variant="ghost" @click="open = false">Cancelar</AppButton>
      <AppButton type="submit" form="delete-account-form" variant="danger" :icon="Trash2" :loading="working">
        Eliminar mi cuenta
      </AppButton>
    </template>
  </AppDialog>
</template>
