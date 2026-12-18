<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { CircleCheck, Package } from '@lucide/vue'
import { storeApi, type Store } from '@/features/store'
import { formatNumber } from '@/shared/lib/format'
import { InputField } from '@/shared/ui'
import { useStepForm, type SaveMode } from '../composables/useStepForm'
import { hasProductInput, validateProduct, type ProductForm } from '../lib/validation'
import FormAlert from './FormAlert.vue'
import StepActions from './StepActions.vue'

/**
 * Paso 3 (spec 1B-2, decisión 4): nombre, precio en CLP y stock, con "Mostrar en mi vitrina" marcada.
 * Si la tienda ya tiene productos (retomó o volvió atrás), se puede continuar sin crear otro.
 */
const props = defineProps<{ store: Store }>()
const emit = defineEmits<{ saved: [store: Store, mode: SaveMode] }>()

const form = ref<ProductForm>({ name: '', price: '', stock: '' })
const published = ref(true)
// Producto ya creado en este paso: si luego falla el guardado del paso, reintentar no lo duplica.
const created = ref(false)
const hasProducts = computed(() => props.store.products.total > 0)
const productsLabel = computed(() => {
  const total = props.store.products.total
  return total === 1 ? '1 producto' : `${formatNumber(total)} productos`
})

const formEl = useTemplateRef<HTMLElement>('formEl')
const alertEl = useTemplateRef<InstanceType<typeof FormAlert>>('alertEl')
const { submitting, fieldErrors, formError, submit, clearError } = useStepForm<keyof ProductForm>({
  form: formEl,
  focusAlert: () => alertEl.value?.focus(),
  serverFields: { name: 'name', priceClp: 'price', stock: 'stock' },
})

watch(() => form.value.name, () => clearError('name'))
watch(() => form.value.price, () => clearError('price'))
watch(() => form.value.stock, () => clearError('stock'))
watch(form, () => {
  created.value = false
}, { deep: true })

async function save(mode: SaveMode): Promise<void> {
  // Con productos ya cargados (o al salir sin escribir nada) no hace falta crear uno.
  const needsProduct = !created.value && (mode === 'continue' ? !hasProducts.value || hasProductInput(form.value) : hasProductInput(form.value))
  const { errors, value } = needsProduct ? validateProduct(form.value) : { errors: {}, value: undefined }
  let saved: Store | undefined
  const ok = await submit(mode, errors, async () => {
    if (value) {
      await storeApi.createProduct({ ...value, published: published.value })
      created.value = true
    }
    saved = await storeApi.saveProductsStep(mode === 'continue')
  })
  if (ok && saved) emit('saved', saved, mode)
}
</script>

<template>
  <div class="flex flex-col gap-gutter-lg">
    <div class="flex flex-col gap-gutter-sm">
      <h1 data-step-heading tabindex="-1" class="font-headline text-headline-md text-on-surface focus-visible:outline-none">
        Agrega tu primer producto
      </h1>
      <p class="font-body text-body-md text-on-surface-variant">
        Empieza con uno; después podrás sumar fotos y más productos.
      </p>
    </div>

    <p
      v-if="hasProducts"
      class="flex items-start gap-gutter-sm rounded-md border border-secondary bg-surface p-gutter-md font-body text-body-sm text-on-surface"
    >
      <CircleCheck class="mt-0.5 size-5 shrink-0 text-on-secondary-container" aria-hidden="true" />
      Ya agregaste {{ productsLabel }}. Puedes continuar o agregar otro.
    </p>

    <FormAlert v-if="formError" ref="alertEl" :message="formError" />

    <form ref="formEl" class="flex flex-col gap-gutter-lg" novalidate aria-label="Primer producto" @submit.prevent="save('continue')">
      <InputField
        v-model="form.name"
        label="Nombre del producto"
        name="productName"
        maxlength="160"
        placeholder="Ej: Marraqueta"
        :icon="Package"
        :required="!hasProducts"
        :error="fieldErrors.name"
      />
      <div class="grid grid-cols-1 gap-gutter-lg sm:grid-cols-2">
        <InputField
          v-model="form.price"
          label="Precio"
          name="price"
          inputmode="numeric"
          prefix="$"
          placeholder="2.500"
          hint="En pesos, sin decimales."
          :required="!hasProducts"
          :error="fieldErrors.price"
        />
        <InputField
          v-model="form.stock"
          label="Unidades disponibles"
          name="stock"
          inputmode="numeric"
          placeholder="20"
          :required="!hasProducts"
          :error="fieldErrors.stock"
        />
      </div>
      <label class="flex min-h-11 cursor-pointer items-start gap-gutter-sm">
        <input
          v-model="published"
          type="checkbox"
          name="published"
          aria-labelledby="published-label"
          aria-describedby="published-hint"
          class="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        />
        <span class="flex flex-col">
          <span id="published-label" class="font-label text-label-lg text-on-surface">Mostrar en mi vitrina</span>
          <span id="published-hint" class="font-body text-body-sm text-on-surface-variant">
            Tus clientes lo verán apenas compartas el enlace de tu tienda.
          </span>
        </span>
      </label>
      <StepActions :submitting="submitting" @later="save('later')" />
    </form>
  </div>
</template>
