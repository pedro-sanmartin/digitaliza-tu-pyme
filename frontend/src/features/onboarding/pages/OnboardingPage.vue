<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { track } from '@/app/analytics'
import { useLogout } from '@/features/auth'
import { setMyStore, useMyStore, type OnboardingStep, type Store } from '@/features/store'
import { AppButton, ErrorState, SkeletonBlock } from '@/shared/ui'
import OnboardingProgress from '../components/OnboardingProgress.vue'
import StepColors from '../components/StepColors.vue'
import StepFirstProduct from '../components/StepFirstProduct.vue'
import StepIdentity from '../components/StepIdentity.vue'
import StepPayments from '../components/StepPayments.vue'
import type { SaveMode } from '../composables/useStepForm'

/**
 * Onboarding de 4 pasos (spec 1B-2). Una sola ruta: el paso pendiente lo decide la API
 * (`onboardingStep`, decisión 1). "Atrás" muestra pasos anteriores con lo guardado; nunca se salta adelante.
 */
const router = useRouter()
const queryClient = useQueryClient()
const { data: store, isPending, isError, isFetching, refetch } = useMyStore()
const { logout, loggingOut } = useLogout()

/** Paso pendiente según la API (sin tienda, el 1); `null` si ya está completo. */
const pendingStep = computed<OnboardingStep | null>(() => (store.value === null ? 1 : (store.value?.onboardingStep ?? null)))
const viewStep = ref<OnboardingStep | null>(null)
const content = useTemplateRef<HTMLElement>('content')

watch(
  () => store.value,
  (value) => {
    if (value === undefined || viewStep.value !== null) return
    if (pendingStep.value === null) {
      void router.replace({ name: 'dashboard' })
      return
    }
    viewStep.value = pendingStep.value
  },
  { immediate: true },
)

async function focusHeading(): Promise<void> {
  await nextTick()
  content.value?.querySelector<HTMLElement>('[data-step-heading]')?.focus()
}

async function onSaved(step: OnboardingStep, saved: Store, mode: SaveMode): Promise<void> {
  setMyStore(queryClient, saved)
  if (mode === 'later') {
    await router.push({ name: 'dashboard' })
    return
  }
  track('onboarding_step', { step })
  if (saved.onboardingStatus === 'completo') {
    track('onboarding_complete', {})
    await router.push({ name: 'dashboard' })
    return
  }
  // Tras volver atrás, "Continuar" lleva al paso siguiente, sin pasar del pendiente.
  const next = Math.min(step + 1, saved.onboardingStep ?? 4) as OnboardingStep
  viewStep.value = next
  await focusHeading()
}

async function goBack(): Promise<void> {
  if (viewStep.value && viewStep.value > 1) {
    viewStep.value = (viewStep.value - 1) as OnboardingStep
    await focusHeading()
  }
}
</script>

<template>
  <div class="flex flex-col gap-gutter-lg">
    <div v-if="isPending" class="flex flex-col gap-gutter-lg" aria-busy="true">
      <SkeletonBlock label="Cargando tu tienda" :lines="2" />
      <SkeletonBlock shape="block" label="Cargando el paso" />
    </div>

    <template v-else-if="isError && store === undefined">
      <h1 class="sr-only">Configura tu tienda</h1>
      <ErrorState
        title="No pudimos cargar tu tienda"
        message="Revisa tu conexión e inténtalo de nuevo."
        :retrying="isFetching"
        @retry="refetch()"
      />
    </template>

    <template v-else-if="viewStep !== null && store !== undefined">
      <OnboardingProgress :step="viewStep" :can-go-back="viewStep > 1" @back="goBack" />
      <div ref="content">
        <StepIdentity v-if="viewStep === 1" :key="1" :store="store" @saved="(saved, mode) => onSaved(1, saved, mode)" />
        <template v-else-if="store">
          <StepColors v-if="viewStep === 2" :key="2" :store="store" @saved="(saved, mode) => onSaved(2, saved, mode)" />
          <StepFirstProduct v-else-if="viewStep === 3" :key="3" :store="store" @saved="(saved, mode) => onSaved(3, saved, mode)" />
          <StepPayments v-else :key="4" :store="store" @saved="(saved, mode) => onSaved(4, saved, mode)" />
        </template>
      </div>
    </template>

    <div class="flex justify-center border-t border-outline-variant pt-gutter-md">
      <AppButton variant="ghost" :loading="loggingOut" @click="logout">Cerrar sesión</AppButton>
    </div>
  </div>
</template>
