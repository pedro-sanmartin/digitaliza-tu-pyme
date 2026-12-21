<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { LogOut } from '@lucide/vue'
import { authApi, useLogout } from '@/features/auth'
import { PaymentHistory, PaymentResult, PlanCheckout } from '@/features/payments'
import { MyPlanCard } from '@/features/plans'
import { useMyStore } from '@/features/store'
import { AppButton, AppCard, ErrorState, SkeletonBlock } from '@/shared/ui'

// El h1 "Mi cuenta" lo pone el header del shell de tienda.
const me = useQuery({ queryKey: ['auth', 'me'], queryFn: authApi.me })
const { logout, loggingOut } = useLogout()
// "Mi plan" (spec 4A-1) es de la tienda: sin tienda no se muestra. Pagar con WebPay y los pagos: spec 4B-1.
const store = useMyStore()
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-gutter-lg">
    <AppCard as="section" padding="lg" aria-labelledby="cuenta-datos" class="flex flex-col gap-gutter-md">
      <h2 id="cuenta-datos" class="font-headline text-title-lg text-on-surface">Tus datos</h2>
      <SkeletonBlock v-if="me.isPending.value" :lines="2" label="Cargando tus datos…" />
      <ErrorState v-else-if="me.isError.value" :retrying="me.isFetching.value" @retry="me.refetch()" />
      <dl v-else-if="me.data.value" class="grid gap-gutter-md sm:grid-cols-2">
        <div class="flex min-w-0 flex-col gap-gutter-xs">
          <dt class="font-label text-label-md text-on-surface-variant">Nombre</dt>
          <dd class="truncate font-body text-body-lg text-on-surface">{{ me.data.value.user.name }}</dd>
        </div>
        <div class="flex min-w-0 flex-col gap-gutter-xs">
          <dt class="font-label text-label-md text-on-surface-variant">Correo</dt>
          <dd class="truncate font-body text-body-lg text-on-surface">{{ me.data.value.user.email }}</dd>
        </div>
      </dl>
    </AppCard>

    <MyPlanCard v-if="store.data.value">
      <template #notice><PaymentResult /></template>
      <PlanCheckout />
      <PaymentHistory />
    </MyPlanCard>

    <AppCard as="section" padding="lg" aria-labelledby="cuenta-sesion" class="flex flex-col items-start gap-gutter-md">
      <div class="flex flex-col gap-gutter-xs">
        <h2 id="cuenta-sesion" class="font-headline text-title-lg text-on-surface">Sesión</h2>
        <p class="font-body text-body-md text-on-surface-variant">
          Si usaste un computador o celular compartido, cierra tu sesión al terminar.
        </p>
      </div>
      <AppButton variant="secondary" :icon="LogOut" :loading="loggingOut" @click="logout">Cerrar sesión</AppButton>
    </AppCard>

    <p class="font-body text-body-sm text-on-surface-variant">
      Pronto podrás editar los datos de tu tienda desde aquí.
    </p>
  </div>
</template>
