<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import { ShieldCheck, Store as StoreIcon } from '@lucide/vue'
import { formatWhatsapp, STORE_CATEGORIES, storeApi, type Store, type StoreCategory } from '@/features/store'
import { InputField, SelectField } from '@/shared/ui'
import { useStepForm, type SaveMode } from '../composables/useStepForm'
import { NAME_MAX, validateIdentity, type IdentityForm } from '../lib/validation'
import FormAlert from './FormAlert.vue'
import StepActions from './StepActions.vue'

/**
 * Paso 1 (mockup P2): nombre, rubro y WhatsApp. Sin tienda la crea (`POST /stores`); con tienda
 * guarda los cambios (`PATCH …/onboarding/1`). El enlace de la vitrina no cambia al renombrar (D-06).
 */
const props = defineProps<{ store: Store | null }>()
const emit = defineEmits<{ saved: [store: Store, mode: SaveMode] }>()

const categories = Object.entries(STORE_CATEGORIES).map(([value, label]) => ({ value, label }))

const form = ref<IdentityForm>({
  name: props.store?.name ?? '',
  category: props.store?.category?.code ?? '',
  whatsapp: formatWhatsapp(props.store?.whatsapp ?? null),
})

const formEl = useTemplateRef<HTMLElement>('formEl')
const alertEl = useTemplateRef<InstanceType<typeof FormAlert>>('alertEl')
const { submitting, fieldErrors, formError, submit, clearError } = useStepForm<keyof IdentityForm>({
  form: formEl,
  focusAlert: () => alertEl.value?.focus(),
  serverFields: { name: 'name', category: 'category', whatsapp: 'whatsapp' },
})

watch(() => form.value.name, () => clearError('name'))
watch(() => form.value.category, () => clearError('category'))
watch(() => form.value.whatsapp, () => clearError('whatsapp'))

async function save(mode: SaveMode): Promise<void> {
  let saved: Store | undefined
  const ok = await submit(mode, validateIdentity(form.value), async () => {
    const input = {
      name: form.value.name.trim(),
      category: form.value.category as StoreCategory,
      whatsapp: form.value.whatsapp.trim(),
      complete: mode === 'continue',
    }
    saved = props.store ? await storeApi.saveIdentity(input) : await storeApi.create(input)
  })
  if (ok && saved) emit('saved', saved, mode)
}
</script>

<template>
  <div class="flex flex-col gap-gutter-lg">
    <div class="flex flex-col gap-gutter-sm">
      <h1 data-step-heading tabindex="-1" class="font-headline text-headline-md text-on-surface focus-visible:outline-none">
        ¡Bienvenido/a a DigitalizaTuPyme!
      </h1>
      <p class="font-body text-body-md text-on-surface-variant">
        Vamos a crear tu tienda en pocos minutos. Sin conocimientos técnicos.
      </p>
    </div>

    <FormAlert v-if="formError" ref="alertEl" :message="formError" />

    <form
      ref="formEl"
      class="flex flex-col gap-gutter-lg"
      novalidate
      aria-label="Datos de tu negocio"
      @submit.prevent="save('continue')"
    >
      <InputField
        v-model="form.name"
        label="Nombre de tu negocio"
        name="storeName"
        autocomplete="organization"
        :maxlength="NAME_MAX"
        placeholder="Ej: Panadería Doña Rosa"
        :icon="StoreIcon"
        required
        :error="fieldErrors.name"
      />
      <SelectField
        v-model="form.category"
        label="¿Qué vendes?"
        name="category"
        placeholder="Selecciona un rubro"
        :options="categories"
        required
        :error="fieldErrors.category"
      />
      <InputField
        v-model="form.whatsapp"
        label="Teléfono de contacto (WhatsApp)"
        type="tel"
        name="whatsapp"
        autocomplete="tel-national"
        inputmode="tel"
        prefix="+56"
        placeholder="9 1234 5678"
        hint="Este número se usará para que te avisemos cuando tengas pedidos nuevos."
        required
        :error="fieldErrors.whatsapp"
      />
      <StepActions :submitting="submitting" @later="save('later')" />
    </form>

    <p class="flex items-center justify-center gap-gutter-xs font-body text-body-sm text-on-surface-variant">
      <ShieldCheck class="size-4 shrink-0" aria-hidden="true" />
      Tus datos están seguros con nosotros
    </p>
  </div>
</template>
