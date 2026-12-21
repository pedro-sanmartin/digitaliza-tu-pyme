<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { Heart, Send } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { AppButton, AppCard, TextareaField } from '@/shared/ui'
import { supportApi } from '../api/support.api'
import { browserStorage, NPS_COMMENT_MAX, npsSnoozed, snoozeNps } from '../lib/support'
import { NPS_STATUS_KEY, useNpsStatus } from '../queries'

/**
 * Encuesta NPS en el Inicio (spec 4D-1, alcance 8): 0 a 10 y un comentario opcional. Aparece cuando la API dice
 * que corresponde (7 días de tienda, una vez cada 90) y "Ahora no" la oculta 30 días en este navegador.
 */
const storage = browserStorage()
const snoozed = ref(npsSnoozed(storage))
const status = useNpsStatus(computed(() => !snoozed.value))
const queryClient = useQueryClient()

const score = ref<number | null>(null)
const comment = ref('')
const sending = ref(false)
const error = ref<string | null>(null)
const thanked = ref(false)

const visible = computed(() => thanked.value || (!snoozed.value && status.data.value === true))
const SCORES = Array.from({ length: 11 }, (_, index) => index)

function later(): void {
  snoozeNps(storage)
  snoozed.value = true
}

async function send(): Promise<void> {
  if (sending.value) return
  if (score.value === null) {
    error.value = 'Elige un número del 0 al 10.'
    return
  }
  sending.value = true
  error.value = null
  try {
    const text = comment.value.trim()
    await supportApi.answerNps({ score: score.value, ...(text && { comment: text }) })
    thanked.value = true
    queryClient.setQueryData(NPS_STATUS_KEY, false)
  } catch (cause) {
    error.value = cause instanceof ApiError ? cause.detail : 'No pudimos guardar tu respuesta. Intenta nuevamente.'
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <AppCard v-if="visible" as="section" padding="lg" aria-labelledby="nps-title" class="flex w-full max-w-3xl flex-col gap-gutter-md" data-nps>
    <template v-if="thanked">
      <h2 id="nps-title" class="inline-flex items-center gap-gutter-sm font-headline text-title-lg text-on-surface">
        <Heart class="size-6 shrink-0 text-secondary" aria-hidden="true" />
        ¡Gracias!
      </h2>
      <p role="status" class="font-body text-body-md text-on-surface-variant">Tu opinión nos ayuda a mejorar DigitalizaTuPyme.</p>
    </template>
    <form v-else class="flex flex-col gap-gutter-md" novalidate @submit.prevent="send">
      <fieldset class="flex flex-col gap-gutter-sm" :aria-describedby="error ? 'nps-error' : 'nps-scale'">
        <legend id="nps-title" class="mb-gutter-sm font-headline text-title-lg text-on-surface">
          ¿Qué tan probable es que recomiendes DigitalizaTuPyme a otro emprendedor?
        </legend>
        <div class="grid grid-cols-6 gap-gutter-xs sm:grid-cols-11">
          <label
            v-for="value in SCORES"
            :key="value"
            :class="[
              'relative flex min-h-11 cursor-pointer items-center justify-center rounded-md border font-label text-label-lg tabular-nums',
              'transition-colors duration-state-change ease-state-change has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary',
              score === value ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant bg-surface text-on-surface hover:border-outline',
            ]"
          >
            <input v-model="score" type="radio" name="npsScore" :value="value" class="sr-only" @change="error = null" />
            {{ value }}
          </label>
        </div>
        <p id="nps-scale" class="flex justify-between font-body text-body-sm text-on-surface-variant">
          <span>0 = Nada probable</span>
          <span>10 = Muy probable</span>
        </p>
      </fieldset>
      <TextareaField
        v-model="comment"
        label="¿Por qué? (opcional)"
        name="npsComment"
        :rows="2"
        :maxlength="NPS_COMMENT_MAX"
      />
      <p v-if="error" id="nps-error" role="alert" class="font-body text-body-sm text-error">{{ error }}</p>
      <div class="flex flex-wrap gap-gutter-sm">
        <AppButton type="submit" variant="secondary" :icon="Send" :loading="sending">Enviar respuesta</AppButton>
        <AppButton variant="ghost" @click="later">Ahora no</AppButton>
      </div>
    </form>
  </AppCard>
</template>
