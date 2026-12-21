<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { CircleAlert, ExternalLink, Save } from '@lucide/vue'
import { FormAlert, NAME_MAX, useStepForm, validateIdentity, validatePayments } from '@/features/onboarding'
import {
  formatWhatsapp,
  PAYMENT_METHODS,
  setMyStore,
  STORE_CATEGORIES,
  storeApi,
  storefrontUrl,
  type PaymentMethod,
  type Store,
  type StoreCategory,
} from '@/features/store'
import { AppButton, AppCard, InputField, SelectField } from '@/shared/ui'

/**
 * "Tu tienda" (spec 4D-1, alcance 7): nombre, rubro, WhatsApp y formas de pago con las reglas del onboarding.
 * El enlace de la vitrina no cambia al renombrar (RB-06).
 */
const props = defineProps<{ store: Store }>()

type Field = 'name' | 'category' | 'whatsapp' | 'paymentMethods'

const categories = Object.entries(STORE_CATEGORIES).map(([value, label]) => ({ value, label }))
const methodOptions = Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value: value as PaymentMethod, label }))

const form = ref({ name: '', category: '', whatsapp: '', paymentMethods: [] as PaymentMethod[] })
function load(store: Store): void {
  form.value = {
    name: store.name,
    category: store.category?.code ?? '',
    whatsapp: formatWhatsapp(store.whatsapp),
    paymentMethods: [...store.paymentMethods],
  }
}
load(props.store)

const saved = ref(false)
const url = computed(() => storefrontUrl(props.store.slug))
const queryClient = useQueryClient()

const formEl = useTemplateRef<HTMLElement>('formEl')
const alertEl = useTemplateRef<InstanceType<typeof FormAlert>>('alertEl')
const { submitting, fieldErrors, formError, submit, clearError } = useStepForm<Field>({
  form: formEl,
  focusAlert: () => alertEl.value?.focus(),
  serverFields: { name: 'name', category: 'category', whatsapp: 'whatsapp', paymentMethods: 'paymentMethods' },
})

for (const field of ['name', 'category', 'whatsapp', 'paymentMethods'] as const) {
  watch(
    () => form.value[field],
    () => {
      clearError(field)
      saved.value = false
    },
    { deep: true },
  )
}

async function save(): Promise<void> {
  const errors = { ...validateIdentity(form.value), ...validatePayments(form.value.paymentMethods) }
  const ok = await submit('continue', errors, async () => {
    const store = await storeApi.update({
      name: form.value.name.trim(),
      category: form.value.category as StoreCategory,
      whatsapp: form.value.whatsapp.trim(),
      paymentMethods: form.value.paymentMethods,
    })
    // El formulario queda como está (recargarlo dispararía los watchers y borraría el aviso de guardado).
    setMyStore(queryClient, store)
  })
  saved.value = ok
}
</script>

<template>
  <AppCard as="section" padding="lg" aria-labelledby="cuenta-tienda" class="flex flex-col gap-gutter-md">
    <div class="flex flex-col gap-gutter-xs">
      <h2 id="cuenta-tienda" class="font-headline text-title-lg text-on-surface">Tu tienda</h2>
      <p class="font-body text-body-md text-on-surface-variant">
        Tu vitrina:
        <a
          :href="url"
          target="_blank"
          rel="noopener"
          class="inline-flex items-center gap-1 break-all font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
          data-store-link
        >
          {{ url }}
          <ExternalLink class="size-4 shrink-0" aria-hidden="true" />
          <span class="sr-only">(se abre en otra pestaña)</span>
        </a>
      </p>
    </div>

    <FormAlert v-if="formError" ref="alertEl" :message="formError" />

    <form ref="formEl" class="flex flex-col gap-gutter-md" novalidate aria-label="Datos de tu tienda" @submit.prevent="save">
      <InputField
        v-model="form.name"
        label="Nombre de tu negocio"
        name="storeName"
        autocomplete="organization"
        :maxlength="NAME_MAX"
        hint="El enlace de tu vitrina no cambia aunque cambies el nombre."
        required
        :error="fieldErrors.name"
      />
      <div class="grid gap-gutter-md sm:grid-cols-2">
        <SelectField
          v-model="form.category"
          label="Rubro"
          name="category"
          placeholder="Selecciona un rubro"
          :options="categories"
          required
          :error="fieldErrors.category"
        />
        <InputField
          v-model="form.whatsapp"
          label="WhatsApp"
          type="tel"
          name="whatsapp"
          autocomplete="tel-national"
          inputmode="tel"
          prefix="+56"
          placeholder="9 1234 5678"
          required
          :error="fieldErrors.whatsapp"
        />
      </div>
      <fieldset class="flex flex-col gap-gutter-sm" :aria-describedby="fieldErrors.paymentMethods ? 'store-payments-error' : undefined">
        <legend class="mb-gutter-sm font-label text-label-md text-on-surface">
          Formas de pago<span class="text-error" aria-hidden="true"> *</span>
        </legend>
        <div class="flex flex-wrap gap-gutter-sm">
          <label
            v-for="option in methodOptions"
            :key="option.value"
            :class="[
              'flex min-h-11 cursor-pointer items-center gap-gutter-sm rounded-md border px-gutter-md py-gutter-sm',
              'font-label text-label-lg text-on-surface transition-colors duration-state-change ease-state-change',
              form.paymentMethods.includes(option.value) ? 'border-primary bg-accent' : 'border-outline-variant bg-surface hover:border-outline',
            ]"
          >
            <input
              v-model="form.paymentMethods"
              type="checkbox"
              name="paymentMethods"
              :value="option.value"
              :aria-invalid="fieldErrors.paymentMethods ? 'true' : undefined"
              class="size-5 shrink-0 cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
            {{ option.label }}
          </label>
        </div>
        <p v-if="fieldErrors.paymentMethods" id="store-payments-error" class="flex items-center gap-gutter-xs font-body text-body-sm text-error">
          <CircleAlert class="size-4 shrink-0" aria-hidden="true" />
          <span>{{ fieldErrors.paymentMethods }}</span>
        </p>
      </fieldset>
      <div class="flex flex-wrap items-center gap-gutter-md">
        <AppButton type="submit" variant="secondary" :icon="Save" :loading="submitting !== null">Guardar tienda</AppButton>
        <p v-if="saved" role="status" class="font-body text-body-sm text-on-surface-variant">Guardamos los datos de tu tienda.</p>
      </div>
    </form>
  </AppCard>
</template>
