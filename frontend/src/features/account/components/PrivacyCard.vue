<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Download, Trash2 } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { saveFile } from '@/shared/lib/download'
import { AppButton, AppCard } from '@/shared/ui'
import { accountApi } from '../api/account.api'
import DeleteAccountDialog from './DeleteAccountDialog.vue'

/** "Privacidad y datos" (spec 4D-1, alcance 7; Ley 19.628): descargar todo en JSON o eliminar la cuenta. */
const downloading = ref(false)
const error = ref<string | null>(null)
const deleteOpen = ref(false)

async function download(): Promise<void> {
  if (downloading.value) return
  downloading.value = true
  error.value = null
  try {
    const file = await accountApi.exportData()
    saveFile(file.blob, file.filename ?? 'mis-datos-digitalizatupyme.json')
  } catch (cause) {
    error.value = cause instanceof ApiError ? cause.detail : 'No pudimos preparar tus datos. Intenta nuevamente.'
  } finally {
    downloading.value = false
  }
}
</script>

<template>
  <AppCard as="section" padding="lg" aria-labelledby="cuenta-privacidad" class="flex flex-col gap-gutter-md">
    <div class="flex flex-col gap-gutter-xs">
      <h2 id="cuenta-privacidad" class="font-headline text-title-lg text-on-surface">Privacidad y datos</h2>
      <p class="font-body text-body-md text-on-surface-variant">
        Tus datos son tuyos: descárgalos cuando quieras o elimina tu cuenta.
        <RouterLink
          to="/privacidad"
          class="font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
        >
          Política de privacidad
        </RouterLink>
      </p>
    </div>
    <p v-if="error" role="alert" class="font-body text-body-sm text-error">{{ error }}</p>
    <div class="flex flex-wrap gap-gutter-sm">
      <AppButton variant="secondary" :icon="Download" :loading="downloading" @click="download">Descargar mis datos</AppButton>
      <AppButton variant="ghost" :icon="Trash2" @click="deleteOpen = true">Eliminar mi cuenta</AppButton>
    </div>
    <DeleteAccountDialog v-model:open="deleteOpen" />
  </AppCard>
</template>
