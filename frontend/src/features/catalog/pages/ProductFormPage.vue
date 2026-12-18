<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { ArrowLeft, PackageX, Save } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { useMyStore } from '@/features/store'
import { formatNumber } from '@/shared/lib/format'
import { AppButton, AppCard, EmptyState, ErrorState, InputField, SkeletonBlock, TextareaField } from '@/shared/ui'
import { catalogApi, type ProductInput } from '../api/catalog.api'
import CategoryField from '../components/CategoryField.vue'
import ImageField from '../components/ImageField.vue'
import UpgradeDialog from '../components/UpgradeDialog.vue'
import { setFlash } from '../composables/useFlash'
import {
  changedFields,
  emptyProductForm,
  formFromProduct,
  validateProductForm,
  type Errors,
  type ProductField,
  type ProductFormValues,
} from '../lib/product-form'
import { invalidateCatalog, useProduct } from '../queries'

/** Agregar (`/productos/nuevo`) y editar (`/productos/:id`) en su propia página (decisión 1 de 2A-2). */

const GENERIC_ERROR = 'Tuvimos un problema. Intenta nuevamente en unos minutos.'
/** Campo de la API → campo del formulario, para los errores 422 / 409. */
const SERVER_FIELDS: Record<string, ProductField> = {
  name: 'name',
  description: 'description',
  priceClp: 'price',
  sku: 'sku',
  categoryId: 'categoryId',
  stock: 'stock',
  minimumStock: 'minimumStock',
  imageUrl: 'image',
}

const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()

const mode = computed<'create' | 'edit'>(() => (route.name === 'producto-nuevo' ? 'create' : 'edit'))
const productId = computed(() => (mode.value === 'edit' ? String(route.params.id ?? '') : null))
const product = useProduct(productId)
const store = useMyStore()

const atLimit = computed(() => {
  const plan = store.data.value?.plan
  const total = store.data.value?.products.total ?? 0
  return mode.value === 'create' && plan?.productLimit != null && total >= plan.productLimit
})
const notFound = computed(() => product.error.value instanceof ApiError && product.error.value.status === 404)

const form = ref<ProductFormValues>(emptyProductForm())
const imageUrl = ref<string | null>(null)
const imageUploading = ref(false)

watch(
  () => product.data.value,
  (loaded) => {
    if (loaded) {
      form.value = formFromProduct(loaded)
      imageUrl.value = loaded.imageUrl
    }
  },
  { immediate: true },
)

const errors = ref<Errors<ProductField>>({})
const formError = ref<string | null>(null)
const saving = ref(false)
const upgradeOpen = ref(false)
const formEl = useTemplateRef<HTMLFormElement>('formEl')
const alertEl = useTemplateRef<HTMLElement>('alertEl')

for (const field of ['name', 'description', 'price', 'sku', 'categoryId', 'stock', 'minimumStock'] as const) {
  const key = field === 'price' ? 'price' : field
  watch(
    () => form.value[key],
    () => {
      if (errors.value[field]) errors.value = { ...errors.value, [field]: undefined }
    },
  )
}
watch(imageUrl, () => {
  if (errors.value.image) errors.value = { ...errors.value, image: undefined }
})

async function focusFirstError(): Promise<void> {
  await nextTick()
  const invalid = formEl.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
  if (invalid) invalid.focus()
  else alertEl.value?.focus()
}

function applyServerError(error: unknown): void {
  if (!(error instanceof ApiError)) {
    formError.value = GENERIC_ERROR
    return
  }
  const fieldErrors: Errors<ProductField> = {}
  for (const item of error.errors) {
    const field = SERVER_FIELDS[item.path]
    if (field && !fieldErrors[field]) fieldErrors[field] = item.message
  }
  errors.value = fieldErrors
  if (Object.keys(fieldErrors).length === 0) formError.value = error.detail
}

async function save(): Promise<void> {
  if (saving.value || imageUploading.value) return
  formError.value = null
  const { errors: clientErrors, value } = validateProductForm(form.value, mode.value)
  errors.value = clientErrors
  if (!value) {
    await focusFirstError()
    return
  }

  const input: ProductInput = { ...value.fields, imageUrl: imageUrl.value }
  saving.value = true
  try {
    if (mode.value === 'create') {
      await catalogApi.create({ ...input, stock: value.stock, minimumStock: value.minimumStock })
      setFlash(`Agregaste "${input.name}" a tu catálogo.`)
    } else if (product.data.value) {
      const changes = changedFields(product.data.value, input)
      if (Object.keys(changes).length > 0) await catalogApi.update(product.data.value.id, changes)
      setFlash(`Guardaste los cambios de "${input.name}".`)
    }
    await invalidateCatalog(queryClient)
    await router.push({ name: 'productos' })
  } catch (error) {
    applyServerError(error)
    await focusFirstError()
  } finally {
    saving.value = false
  }
}

const stockLabel = computed(() => {
  const stock = product.data.value?.stock
  if (!stock) return ''
  return `${formatNumber(stock.current)} unidades (mínimo ${formatNumber(stock.minimum)})`
})
</script>

<template>
  <div class="mx-auto flex w-full max-w-3xl flex-col gap-gutter-lg">
    <AppButton variant="ghost" :icon="ArrowLeft" :to="{ name: 'productos' }" class="self-start">
      Volver a mis productos
    </AppButton>

    <SkeletonBlock v-if="mode === 'edit' && product.isPending.value" :lines="6" label="Cargando producto…" />
    <EmptyState
      v-else-if="notFound"
      :icon="PackageX"
      title="No encontramos ese producto"
      description="Puede que lo hayas eliminado o que el enlace esté incompleto."
    >
      <template #action>
        <AppButton variant="secondary" :to="{ name: 'productos' }">Ver mis productos</AppButton>
      </template>
    </EmptyState>
    <ErrorState v-else-if="product.isError.value" :retrying="product.isFetching.value" @retry="product.refetch()" />
    <EmptyState
      v-else-if="atLimit"
      title="Llegaste al límite de tu plan"
      :description="`Tu ${store.data.value?.plan.name ?? 'plan'} permite ${formatNumber(store.data.value?.plan.productLimit ?? 0)} productos. Oculta o elimina alguno, o mejora tu plan.`"
    >
      <template #action>
        <AppButton variant="secondary" @click="upgradeOpen = true">Mejorar plan</AppButton>
      </template>
    </EmptyState>

    <form
      v-else
      ref="formEl"
      novalidate
      :aria-label="mode === 'create' ? 'Nuevo producto' : 'Editar producto'"
      class="flex flex-col gap-gutter-lg"
      @submit.prevent="save"
    >
      <div
        v-if="formError"
        ref="alertEl"
        role="alert"
        tabindex="-1"
        class="rounded-md border border-error bg-surface p-gutter-md font-body text-body-sm text-error focus-visible:outline-2 focus-visible:outline-error"
      >
        {{ formError }}
      </div>

      <AppCard as="section" aria-labelledby="datos-producto" class="flex flex-col gap-gutter-lg">
        <h2 id="datos-producto" class="font-headline text-title-md text-on-surface">Datos del producto</h2>
        <InputField
          v-model="form.name"
          label="Nombre"
          name="name"
          maxlength="160"
          placeholder="Ej: Marraqueta"
          required
          :error="errors.name"
        />
        <TextareaField
          v-model="form.description"
          label="Descripción"
          name="description"
          maxlength="2000"
          :rows="3"
          hint="Opcional. Cuenta qué lo hace especial."
          :error="errors.description"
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
            required
            :error="errors.price"
          />
          <InputField
            v-model="form.sku"
            label="SKU"
            name="sku"
            maxlength="60"
            placeholder="Ej: PAN-001"
            hint="Opcional. Tu código interno."
            :error="errors.sku"
          />
        </div>
        <CategoryField v-model="form.categoryId" :error="errors.categoryId" />
      </AppCard>

      <AppCard as="section" aria-label="Foto del producto">
        <ImageField v-model="imageUrl" :name="form.name" :error="errors.image" @uploading="imageUploading = $event" />
      </AppCard>

      <AppCard as="section" aria-labelledby="stock-producto" class="flex flex-col gap-gutter-lg">
        <h2 id="stock-producto" class="font-headline text-title-md text-on-surface">Stock</h2>
        <div v-if="mode === 'create'" class="grid grid-cols-1 gap-gutter-lg sm:grid-cols-2">
          <InputField
            v-model="form.stock"
            label="Unidades disponibles"
            name="stock"
            inputmode="numeric"
            placeholder="20"
            required
            :error="errors.stock"
          />
          <InputField
            v-model="form.minimumStock"
            label="Stock mínimo"
            name="minimumStock"
            inputmode="numeric"
            hint="Te avisaremos cuando quede esta cantidad o menos."
            :error="errors.minimumStock"
          />
        </div>
        <p v-else class="font-body text-body-md text-on-surface">
          {{ stockLabel }}.
          <span class="text-on-surface-variant">El stock se ajusta en Inventario.</span>
        </p>
        <label class="flex min-h-11 cursor-pointer items-start gap-gutter-sm">
          <input
            v-model="form.published"
            type="checkbox"
            name="published"
            aria-labelledby="published-label"
            aria-describedby="published-hint"
            class="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          />
          <span class="flex flex-col">
            <span id="published-label" class="font-label text-label-lg text-on-surface">Mostrar en mi vitrina</span>
            <span id="published-hint" class="font-body text-body-sm text-on-surface-variant">
              Si lo desmarcas, el producto queda oculto para tus clientes.
            </span>
          </span>
        </label>
      </AppCard>

      <div class="flex flex-col-reverse gap-gutter-sm sm:flex-row sm:justify-end">
        <AppButton variant="ghost" :to="{ name: 'productos' }">Cancelar</AppButton>
        <AppButton type="submit" :icon="Save" :loading="saving" :disabled="imageUploading">
          {{ mode === 'create' ? 'Agregar producto' : 'Guardar cambios' }}
        </AppButton>
      </div>
    </form>

    <UpgradeDialog v-model:open="upgradeOpen" />
  </div>
</template>
