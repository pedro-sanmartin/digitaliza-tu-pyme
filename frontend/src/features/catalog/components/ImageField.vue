<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId } from 'vue'
import { CircleAlert, ImagePlus, LoaderCircle, Trash2 } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { catalogApi } from '../api/catalog.api'
import { IMAGE_ACCEPT, ImageUploadError, checkImageFile, uploadImage } from '../lib/image-upload'

/**
 * Foto del producto (spec 2A-2, alcance 5; D-05). Al elegir el archivo se revisa en el navegador y
 * se sube directo a Cloudinary con la firma; el modelo es la URL resultante (o `null` sin foto).
 */
const model = defineModel<string | null>({ required: true })
const props = defineProps<{ name: string; error?: string }>()
const emit = defineEmits<{ uploading: [value: boolean] }>()

const inputId = `image-${useId()}`
const errorId = `${inputId}-error`
const preview = ref<string | null>(null)
const uploading = ref(false)
const localError = ref<string | null>(null)
const status = ref('')

const shown = computed(() => preview.value ?? model.value)
const message = computed(() => localError.value ?? props.error)

/** 503 = Cloudinary sin configurar (2A-1); el cliente HTTP muestra un mensaje genérico para los 5xx. */
function uploadErrorMessage(cause: unknown): string {
  if (cause instanceof ApiError) {
    return cause.status === 503 ? 'Las fotos todavía no están disponibles. Intenta más tarde.' : cause.detail
  }
  if (cause instanceof ImageUploadError) return cause.message
  return 'No pudimos subir la foto. Intenta de nuevo.'
}

function clearPreview(): void {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = null
}
onBeforeUnmount(clearPreview)

async function onChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  localError.value = checkImageFile(file)
  if (localError.value) return

  clearPreview()
  preview.value = URL.createObjectURL(file)
  uploading.value = true
  emit('uploading', true)
  status.value = 'Subiendo foto…'
  try {
    const signature = await catalogApi.uploadSignature()
    model.value = await uploadImage(file, signature)
    status.value = 'Foto lista.'
  } catch (cause) {
    clearPreview()
    status.value = ''
    localError.value = uploadErrorMessage(cause)
  } finally {
    uploading.value = false
    emit('uploading', false)
  }
}

function remove(): void {
  clearPreview()
  localError.value = null
  model.value = null
  status.value = 'Foto quitada.'
}
</script>

<template>
  <div class="flex flex-col gap-gutter-sm">
    <span class="font-label text-label-md text-on-surface">Foto</span>
    <div class="flex flex-col gap-gutter-md sm:flex-row sm:items-center">
      <div class="relative flex size-32 shrink-0 items-center justify-center overflow-hidden rounded-md border border-outline-variant bg-surface-container">
        <img v-if="shown" :src="shown" :alt="`Foto de ${name || 'el producto'}`" class="size-full object-cover" />
        <ImagePlus v-else class="size-8 text-on-surface-variant" aria-hidden="true" />
        <div v-if="uploading" class="absolute inset-0 flex items-center justify-center bg-surface/80">
          <LoaderCircle class="size-8 animate-spin text-primary" aria-hidden="true" />
        </div>
      </div>
      <div class="flex flex-col gap-gutter-sm">
        <div class="flex flex-wrap gap-gutter-sm">
          <!-- El input queda accesible (enfocable con teclado); la etiqueta luce como botón. -->
          <input
            :id="inputId"
            type="file"
            name="image"
            :accept="IMAGE_ACCEPT"
            :disabled="uploading"
            :aria-invalid="message ? 'true' : undefined"
            :aria-describedby="message ? errorId : `${inputId}-hint`"
            class="peer sr-only"
            @change="onChange"
          />
          <label
            :for="inputId"
            :class="[
              'inline-flex min-h-11 cursor-pointer items-center gap-gutter-sm rounded-md border border-primary bg-surface px-gutter-lg py-gutter-sm',
              'font-label text-label-lg text-primary transition-colors duration-state-change ease-state-change hover:bg-accent',
              'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary',
              uploading ? 'pointer-events-none opacity-60' : '',
            ]"
          >
            <ImagePlus class="size-5" aria-hidden="true" />
            {{ shown ? 'Cambiar foto' : 'Subir foto' }}
          </label>
          <button
            v-if="shown && !uploading"
            type="button"
            class="inline-flex min-h-11 cursor-pointer items-center gap-gutter-sm rounded-md px-gutter-md font-label text-label-lg text-error hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
            @click="remove"
          >
            <Trash2 class="size-5" aria-hidden="true" />
            Quitar foto
          </button>
        </div>
        <p :id="`${inputId}-hint`" class="font-body text-body-sm text-on-surface-variant">JPG, PNG o WebP de hasta 5 MB.</p>
        <p v-if="message" :id="errorId" role="alert" class="flex items-center gap-gutter-xs font-body text-body-sm text-error">
          <CircleAlert class="size-4 shrink-0" aria-hidden="true" />
          <span>{{ message }}</span>
        </p>
        <p class="sr-only" aria-live="polite">{{ status }}</p>
      </div>
    </div>
  </div>
</template>
