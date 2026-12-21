<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Copy, ExternalLink, MessageCircle, Store } from '@lucide/vue'
import { storefrontUrl, whatsappShareUrl } from '@/features/store'
import { AppButton } from '@/shared/ui'

/**
 * "Tu vitrina" en el Inicio (spec 3B-2, decisión 4): el enlace público de la tienda para verlo, copiarlo
 * o compartirlo por WhatsApp. Si el navegador no deja copiar, el enlace queda seleccionado.
 */
const props = defineProps<{ name: string; slug: string; activated: boolean }>()

const url = computed(() => storefrontUrl(props.slug))
const share = computed(() => whatsappShareUrl(props.name, url.value))
const id = useId()
const inputId = `storefront-link-${id}`
const status = ref('')

async function copy(): Promise<void> {
  status.value = ''
  try {
    await navigator.clipboard.writeText(url.value)
    status.value = 'Enlace copiado'
  } catch {
    const input = document.getElementById(inputId) as HTMLInputElement | null
    input?.focus()
    input?.select()
    status.value = 'No pudimos copiarlo: el enlace quedó seleccionado para que lo copies.'
  }
}
</script>

<template>
  <section
    aria-labelledby="storefront-share-title"
    class="@container flex flex-col gap-gutter-md rounded-lg border border-outline-variant bg-surface p-gutter-md shadow-sm md:p-gutter-lg"
  >
    <!--
      5A-2 (ajuste 2): en una columna angosta del Inicio se oculta el ícono y los botones van a todo el ancho.
      Ajuste 5: si la tarjeta se estira, el enlace y los botones bajan al pie.
    -->
    <div class="flex flex-1 flex-col gap-gutter-md">
      <div class="flex items-start gap-gutter-md">
        <span class="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent @max-sm:hidden">
          <Store class="size-5" aria-hidden="true" />
        </span>
        <div class="flex min-w-0 flex-col gap-gutter-xs">
          <h2 id="storefront-share-title" class="font-headline text-title-lg text-on-surface">Tu vitrina</h2>
          <p class="font-body text-body-md text-on-surface-variant">
            Comparte este enlace por WhatsApp: tus clientes ven tus productos y te hacen pedidos sin crear una cuenta.
          </p>
        </div>
      </div>
      <div class="flex min-w-0 flex-1 flex-col justify-end gap-gutter-sm">
        <div class="flex flex-col gap-gutter-xs">
          <label :for="inputId" class="font-label text-label-md text-on-surface">Enlace de tu vitrina</label>
          <input
            :id="inputId"
            :value="url"
            readonly
            class="min-h-11 w-full min-w-0 rounded-md border border-outline bg-surface-container px-gutter-md font-body text-body-md text-on-surface focus-visible:outline-2 focus-visible:outline-primary"
            @focus="($event.target as HTMLInputElement).select()"
          />
        </div>
        <p v-if="!activated" class="font-body text-body-sm text-on-surface-variant">
          Publica al menos un producto para que tus clientes lo vean en tu vitrina.
        </p>
        <div class="flex flex-wrap gap-gutter-sm *:w-full @lg:*:w-auto">
          <AppButton variant="secondary" :icon="ExternalLink" :href="url">Ver mi vitrina</AppButton>
          <AppButton variant="secondary" :icon="Copy" @click="copy">Copiar enlace</AppButton>
          <AppButton variant="secondary" :icon="MessageCircle" :href="share">Compartir por WhatsApp</AppButton>
        </div>
      </div>
    </div>
    <p role="status" class="font-body text-body-sm text-on-surface-variant" :class="{ 'sr-only': !status }">{{ status }}</p>
  </section>
</template>
