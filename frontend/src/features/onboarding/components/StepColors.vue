<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { Check, ImagePlus } from '@lucide/vue'
import { storeApi, type Store } from '@/features/store'
import { AppButton } from '@/shared/ui'
import { useStepForm, type SaveMode } from '../composables/useStepForm'
import { DEFAULT_PALETTE, PALETTES, paletteOf } from '../data/palettes'
import FormAlert from './FormAlert.vue'
import StepActions from './StepActions.vue'

/**
 * Paso 2 (spec 1B-2, decisión 3): una de 6 paletas con buen contraste y vista previa, u "Omitir por ahora".
 * El logo llega con Cloudinary en 2A-1. Los colores de la tienda se aplican con variables CSS.
 */
const props = defineProps<{ store: Store }>()
const emit = defineEmits<{ saved: [store: Store, mode: SaveMode] }>()

const selectedId = ref(paletteOf(props.store.primaryColor, props.store.secondaryColor)?.id ?? '')
const selected = computed(() => PALETTES.find((palette) => palette.id === selectedId.value))
// Sin elección, la vista previa muestra los colores de la marca.
const preview = computed(() => selected.value ?? DEFAULT_PALETTE)

const skipping = ref(false)
const formEl = useTemplateRef<HTMLElement>('formEl')
const alertEl = useTemplateRef<InstanceType<typeof FormAlert>>('alertEl')
const { submitting, formError, submit } = useStepForm<never>({
  form: formEl,
  focusAlert: () => alertEl.value?.focus(),
  serverFields: {},
})

async function save(mode: SaveMode, skip = false): Promise<void> {
  let saved: Store | undefined
  skipping.value = skip
  const colors = !skip && selected.value ? { primaryColor: selected.value.primary, secondaryColor: selected.value.secondary } : {}
  const ok = await submit(mode, {}, async () => {
    saved = await storeApi.saveColors({ ...colors, complete: mode === 'continue' })
  })
  skipping.value = false
  if (ok && saved) emit('saved', saved, mode)
}
</script>

<template>
  <div class="flex flex-col gap-gutter-lg">
    <div class="flex flex-col gap-gutter-sm">
      <h1 data-step-heading tabindex="-1" class="font-headline text-headline-md text-on-surface focus-visible:outline-none">
        Elige los colores de tu tienda
      </h1>
      <p class="font-body text-body-md text-on-surface-variant">
        Así se verá tu vitrina. Puedes cambiarlos cuando quieras.
      </p>
    </div>

    <FormAlert v-if="formError" ref="alertEl" :message="formError" />

    <form ref="formEl" class="flex flex-col gap-gutter-lg" novalidate aria-label="Colores de tu tienda" @submit.prevent="save('continue')">
      <fieldset class="flex flex-col gap-gutter-sm">
        <legend class="mb-gutter-sm font-label text-label-md text-on-surface">Paleta de colores</legend>
        <div class="grid grid-cols-2 gap-gutter-sm sm:grid-cols-3">
          <label
            v-for="palette in PALETTES"
            :key="palette.id"
            :style="{ '--swatch-primary': palette.primary, '--swatch-secondary': palette.secondary }"
            :class="[
              'relative flex min-h-11 cursor-pointer items-center gap-gutter-sm rounded-md border-2 p-gutter-sm',
              'transition-colors duration-state-change ease-state-change has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary',
              selectedId === palette.id ? 'border-primary bg-accent' : 'border-outline-variant bg-surface hover:border-outline',
            ]"
          >
            <input v-model="selectedId" type="radio" name="palette" :value="palette.id" class="sr-only" />
            <span class="flex shrink-0 overflow-hidden rounded-full border border-outline-variant" aria-hidden="true">
              <span class="size-6 bg-(--swatch-primary)" />
              <span class="size-6 bg-(--swatch-secondary)" />
            </span>
            <span class="font-label text-label-md text-on-surface">{{ palette.name }}</span>
            <Check v-if="selectedId === palette.id" class="ml-auto size-5 shrink-0 text-primary" aria-hidden="true" />
          </label>
        </div>
      </fieldset>

      <section
        aria-label="Vista previa"
        :style="{ '--store-primary': preview.primary, '--store-secondary': preview.secondary }"
        class="overflow-hidden rounded-lg border border-outline-variant bg-surface"
      >
        <p class="sr-only">Vista previa con la paleta {{ preview.name }}</p>
        <div class="bg-(--store-primary) px-gutter-md py-gutter-sm font-headline text-title-md text-on-primary" aria-hidden="true">
          {{ store.name }}
        </div>
        <div class="h-1.5 bg-(--store-secondary)" aria-hidden="true" />
        <div class="flex items-center justify-between gap-gutter-md p-gutter-md" aria-hidden="true">
          <span class="font-body text-body-sm text-on-surface-variant">Así se verán tus botones</span>
          <span class="rounded-md bg-(--store-primary) px-gutter-md py-gutter-sm font-label text-label-md text-on-primary">
            Hacer pedido
          </span>
        </div>
      </section>

      <p class="flex items-start gap-gutter-sm rounded-md bg-surface p-gutter-md font-body text-body-sm text-on-surface-variant">
        <ImagePlus class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        Podrás subir tu logo más adelante, desde tu tienda.
      </p>

      <StepActions :submitting="skipping ? null : submitting" :disabled="skipping" @later="save('later')" />
      <AppButton
        variant="secondary"
        block
        :loading="skipping && submitting === 'continue'"
        :disabled="submitting !== null && !skipping"
        @click="save('continue', true)"
      >
        Omitir por ahora
      </AppButton>
    </form>
  </div>
</template>
