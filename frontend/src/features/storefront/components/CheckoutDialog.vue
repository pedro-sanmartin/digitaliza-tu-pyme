<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
import { MessageCircle, Send } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { formatCLP, formatNumber } from '@/shared/lib/format'
import { AppButton, AppDialog, InputField } from '@/shared/ui'
import { storefrontApi, type PublicStore } from '../api/storefront.api'
import { linesTotal, type CartLine } from '../lib/cart'
import {
  checkoutFailure,
  displayPhone,
  noticeLink,
  paymentText,
  validateCheckout,
  type CheckoutErrors,
  type CheckoutFailure,
  type ConfirmedOrder,
} from '../lib/storefront'
import QuantityStepper from './QuantityStepper.vue'

/**
 * "Tu pedido" (spec 3B-2, alcance 3 y 5): líneas con cantidades y total, formulario del cliente y, al
 * enviar, la confirmación con el código y el aviso por WhatsApp. Los datos del cliente solo viven aquí,
 * en memoria: nunca se guardan en el navegador.
 */
const props = defineProps<{ slug: string; store: PublicStore; lines: CartLine[] }>()
const emit = defineEmits<{
  increment: [productId: string]
  decrement: [productId: string]
  remove: [productId: string]
  /** El pedido se registró: la página vacía el carrito. */
  placed: []
}>()
const open = defineModel<boolean>('open', { default: false })

const form = reactive({ customerName: '', customerPhone: '', customerEmail: '' })
/** Campo trampa (decisión 4 de 3B-1): nadie lo ve; si un bot lo llena, la API rechaza el pedido. */
const trap = ref('')
const errors = ref<CheckoutErrors>({})
const failure = ref<CheckoutFailure | null>(null)
const attempted = ref(false)
const sending = ref(false)
const confirmed = ref<(ConfirmedOrder & { lines: { name: string; quantity: number; subtotalClp: number }[]; phone: string }) | null>(null)

const root = useTemplateRef<HTMLElement>('root')
const total = computed(() => linesTotal(props.lines))
const payments = computed(() => paymentText(props.store.paymentMethods))
const notice = computed(() => (confirmed.value ? noticeLink(confirmed.value) : null))

watch(form, () => {
  if (attempted.value) errors.value = validateCheckout(form)
})

watch(open, (value) => {
  if (value || !confirmed.value) return
  // Cerrar la confirmación deja el formulario listo para otro pedido.
  confirmed.value = null
  Object.assign(form, { customerName: '', customerPhone: '', customerEmail: '' })
  attempted.value = false
  errors.value = {}
})

const lineError = (productId: string): string | undefined => failure.value?.byLine[productId]

function clearLineError(productId: string): void {
  if (failure.value?.byLine[productId]) {
    const { [productId]: _removed, ...rest } = failure.value.byLine
    failure.value = { ...failure.value, byLine: rest }
  }
}

function change(kind: 'increment' | 'decrement' | 'remove', productId: string): void {
  clearLineError(productId)
  if (kind === 'increment') emit('increment', productId)
  else if (kind === 'decrement') emit('decrement', productId)
  else emit('remove', productId)
}

async function focusFirstProblem(): Promise<void> {
  await nextTick()
  const target =
    root.value?.querySelector<HTMLElement>('[data-checkout-alert]') ?? root.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
  target?.focus()
}

async function focusConfirmation(): Promise<void> {
  await nextTick()
  const title = root.value?.closest('dialog')?.querySelector<HTMLElement>('h2')
  if (!title) return
  title.setAttribute('tabindex', '-1')
  title.focus()
}

async function submit(): Promise<void> {
  if (sending.value || props.lines.length === 0) return
  attempted.value = true
  failure.value = null
  errors.value = validateCheckout(form)
  if (Object.keys(errors.value).length > 0) {
    await focusFirstProblem()
    return
  }

  const items = props.lines.map((line) => ({ productId: line.product.id, quantity: line.quantity }))
  sending.value = true
  try {
    const placed = await storefrontApi.order(props.slug, {
      customerName: form.customerName.trim(),
      customerPhone: form.customerPhone.trim(),
      customerEmail: form.customerEmail.trim(),
      items,
      website: trap.value,
    })
    confirmed.value = {
      storeName: placed.store.name,
      storeWhatsapp: placed.store.whatsapp,
      orderCode: placed.order.orderCode,
      customerName: placed.order.customerName,
      lines: placed.order.lines,
      totalClp: placed.order.totalClp,
      phone: displayPhone(form.customerPhone),
    }
    emit('placed')
    await focusConfirmation()
  } catch (error) {
    if (!(error instanceof ApiError)) throw error
    failure.value = checkoutFailure(error, items.map((item) => item.productId))
    errors.value = { ...failure.value.fields }
    await focusFirstProblem()
  } finally {
    sending.value = false
  }
}

const legalLink = 'font-semibold text-primary underline focus-visible:outline-2 focus-visible:outline-primary'
const removeButton =
  'inline-flex min-h-11 cursor-pointer items-center rounded-md px-gutter-sm font-label text-label-md font-semibold text-error hover:underline focus-visible:outline-2 focus-visible:outline-primary'
</script>

<template>
  <AppDialog v-model:open="open" :title="confirmed ? '¡Pedido enviado!' : 'Tu pedido'">
    <div ref="root" class="flex flex-col gap-gutter-lg">
      <!-- Confirmación (decisión 5 de 3B-1) -->
      <template v-if="confirmed">
        <div class="flex flex-col gap-gutter-xs rounded-lg bg-secondary-container p-gutter-md text-on-secondary-container">
          <p class="font-body text-body-md">Tu código de pedido es</p>
          <p class="font-headline text-headline-md tabular-nums" data-order-code>{{ confirmed.orderCode }}</p>
          <p class="font-body text-body-sm">La tienda te contactará al <span class="whitespace-nowrap">{{ confirmed.phone }}</span>.</p>
        </div>
        <section aria-labelledby="confirmed-lines-title" class="flex flex-col gap-gutter-sm">
          <h3 id="confirmed-lines-title" class="font-headline text-title-md text-on-surface">Resumen</h3>
          <ul class="flex flex-col divide-y divide-outline-variant">
            <li
              v-for="line in confirmed.lines"
              :key="line.name"
              class="flex items-baseline justify-between gap-gutter-md py-gutter-sm font-body text-body-md text-on-surface"
            >
              <span class="min-w-0 break-words">{{ formatNumber(line.quantity) }} × {{ line.name }}</span>
              <span class="shrink-0 tabular-nums">{{ formatCLP(line.subtotalClp) }}</span>
            </li>
          </ul>
          <p class="flex items-baseline justify-between gap-gutter-md font-headline text-title-md text-on-surface">
            <span>Total</span>
            <span class="tabular-nums">{{ formatCLP(confirmed.totalClp) }}</span>
          </p>
        </section>
        <p v-if="payments" class="font-body text-body-md text-on-surface-variant">{{ payments }}</p>
        <p v-if="notice" class="font-body text-body-sm text-on-surface-variant">
          Avísale a la tienda por WhatsApp para que vea tu pedido más rápido.
        </p>
      </template>

      <!-- Pedido y formulario -->
      <template v-else>
        <p
          v-if="failure?.message"
          role="alert"
          tabindex="-1"
          data-checkout-alert
          class="rounded-md border border-error bg-surface p-gutter-md font-body text-body-sm text-error focus-visible:outline-2 focus-visible:outline-error"
        >
          {{ failure.message }}
        </p>

        <p v-if="lines.length === 0" class="font-body text-body-md text-on-surface-variant">
          Tu pedido está vacío. Agrega productos desde la vitrina.
        </p>
        <section v-else aria-labelledby="cart-lines-title" class="flex flex-col gap-gutter-sm">
          <h3 id="cart-lines-title" class="sr-only">Productos de tu pedido</h3>
          <ul class="flex flex-col divide-y divide-outline-variant">
            <li v-for="line in lines" :key="line.product.id" class="flex flex-col gap-gutter-sm py-gutter-sm" :data-cart-line="line.product.id">
              <div class="flex items-baseline justify-between gap-gutter-md">
                <p class="min-w-0 font-label text-label-lg break-words text-on-surface">{{ line.product.name }}</p>
                <p class="shrink-0 font-label text-label-lg font-semibold text-on-surface tabular-nums">
                  {{ formatCLP(line.subtotalClp) }}
                </p>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
                <QuantityStepper
                  class="w-36"
                  :name="line.product.name"
                  :quantity="line.quantity"
                  @increment="change('increment', line.product.id)"
                  @decrement="change('decrement', line.product.id)"
                />
                <span class="font-body text-body-sm text-on-surface-variant tabular-nums">
                  {{ formatCLP(line.product.priceClp) }} c/u
                </span>
                <button
                  type="button"
                  :class="removeButton"
                  :aria-label="`Quitar ${line.product.name} del pedido`"
                  @click="change('remove', line.product.id)"
                >
                  Quitar
                </button>
              </div>
              <p v-if="lineError(line.product.id)" class="font-body text-body-sm text-error">{{ lineError(line.product.id) }}</p>
            </li>
          </ul>
          <p class="flex items-baseline justify-between gap-gutter-md font-headline text-title-md text-on-surface">
            <span>Total</span>
            <span class="tabular-nums" data-cart-total>{{ formatCLP(total) }}</span>
          </p>
        </section>

        <form id="checkout-form" novalidate class="flex flex-col gap-gutter-md" @submit.prevent="submit">
          <h3 class="font-headline text-title-md text-on-surface">Tus datos</h3>
          <InputField
            v-model="form.customerName"
            label="Nombre"
            required
            autocomplete="name"
            maxlength="140"
            :error="errors.customerName"
          />
          <InputField
            v-model="form.customerPhone"
            label="Celular"
            type="tel"
            prefix="+56"
            required
            inputmode="tel"
            autocomplete="tel-national"
            placeholder="9 1234 5678"
            hint="La tienda te contactará a este número."
            :error="errors.customerPhone"
          />
          <InputField
            v-model="form.customerEmail"
            label="Correo (opcional)"
            type="email"
            autocomplete="email"
            maxlength="150"
            :error="errors.customerEmail"
          />
          <!-- Campo trampa: oculto para las personas y los lectores de pantalla, fuera del orden del teclado. -->
          <div class="sr-only" aria-hidden="true">
            <label for="checkout-website">Sitio web</label>
            <input id="checkout-website" v-model="trap" name="website" type="text" tabindex="-1" autocomplete="off" />
          </div>
          <p v-if="payments" class="font-body text-body-md text-on-surface-variant">{{ payments }}</p>
          <p class="font-body text-body-sm text-on-surface-variant">
            Usaremos tus datos solo para que {{ store.name }} te contacte por este pedido.
            <a href="/privacidad" target="_blank" rel="noopener" :class="legalLink">
              Lee la Política de privacidad<span class="sr-only"> (se abre en otra pestaña)</span>
            </a>
          </p>
        </form>
      </template>
    </div>

    <template #actions>
      <template v-if="confirmed">
        <AppButton variant="secondary" @click="open = false">Seguir viendo productos</AppButton>
        <AppButton v-if="notice" :icon="MessageCircle" :href="notice">Avisar a la tienda por WhatsApp</AppButton>
      </template>
      <template v-else>
        <AppButton variant="secondary" @click="open = false">Seguir viendo productos</AppButton>
        <AppButton type="submit" form="checkout-form" :icon="Send" :loading="sending" :disabled="lines.length === 0">
          Enviar pedido
        </AppButton>
      </template>
    </template>
  </AppDialog>
</template>
