<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { EyeOff, Trash2 } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { AppButton, AppDialog } from '@/shared/ui'
import { catalogApi, type ProductListItem } from '../api/catalog.api'
import { invalidateCatalog } from '../queries'

/**
 * Eliminar con confirmación (decisión 4 de 2A-2). Con ventas la API responde 409: el mismo diálogo
 * lo explica y ofrece "Ocultar de mi vitrina" (o solo informa si ya está oculto).
 */
const props = defineProps<{ product: ProductListItem | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ done: [message: string] }>()

const queryClient = useQueryClient()
const step = ref<'confirm' | 'has-sales'>('confirm')
const working = ref(false)
const error = ref<string | null>(null)

watch(open, (value) => {
  if (value) {
    step.value = 'confirm'
    error.value = null
  }
})

const title = computed(() =>
  step.value === 'confirm' ? `¿Eliminar "${props.product?.name ?? ''}"?` : 'Este producto tiene ventas',
)
const description = computed(() => {
  if (step.value === 'confirm') return 'Se borrará junto con su foto y su inventario. Esta acción no se puede deshacer.'
  return props.product?.published
    ? 'Para no perder el historial de tus pedidos y reportes no se puede eliminar. Puedes ocultarlo: tus clientes dejarán de verlo en tu vitrina.'
    : 'Para no perder el historial de tus pedidos y reportes no se puede eliminar. Ya está oculto de tu vitrina.'
})

async function run(action: () => Promise<unknown>, message: string): Promise<void> {
  if (working.value) return
  working.value = true
  error.value = null
  try {
    await action()
    await invalidateCatalog(queryClient)
    open.value = false
    emit('done', message)
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 409 && step.value === 'confirm') step.value = 'has-sales'
    else error.value = cause instanceof ApiError ? cause.detail : 'Tuvimos un problema. Intenta nuevamente.'
  } finally {
    working.value = false
  }
}

function remove(): void {
  const product = props.product
  if (product) void run(() => catalogApi.remove(product.id), `Eliminaste "${product.name}".`)
}

function hide(): void {
  const product = props.product
  if (product) void run(() => catalogApi.update(product.id, { published: false }), `"${product.name}" quedó oculto de tu vitrina.`)
}
</script>

<template>
  <AppDialog v-model:open="open" :title="title" :description="description">
    <p v-if="error" role="alert" class="font-body text-body-sm text-error">{{ error }}</p>
    <template #actions>
      <AppButton variant="ghost" @click="open = false">{{ step === 'confirm' ? 'Cancelar' : 'Cerrar' }}</AppButton>
      <AppButton v-if="step === 'confirm'" variant="danger" :icon="Trash2" :loading="working" @click="remove">
        Eliminar
      </AppButton>
      <AppButton v-else-if="product?.published" variant="secondary" :icon="EyeOff" :loading="working" @click="hide">
        Ocultar de mi vitrina
      </AppButton>
    </template>
  </AppDialog>
</template>
