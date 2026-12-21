import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Plugin } from 'vue'
import { ApiError } from '@/app/http'
import { createQueryClient } from '@/app/query'
import { storeApi, type Store } from '@/features/store'
import { createTestRouter } from '@/shared/testing/router'
import { useSessionStore } from '@/stores/session'
import { accountApi } from '../api/account.api'
import { authApi } from '@/features/auth/api/auth.api'
import { saveFile } from '@/shared/lib/download'
import DeleteAccountDialog from './DeleteAccountDialog.vue'
import PrivacyCard from './PrivacyCard.vue'
import ProfileCard from './ProfileCard.vue'
import StoreCard from './StoreCard.vue'

vi.mock('../api/account.api', async (original) => ({
  ...(await original<typeof import('../api/account.api')>()),
  accountApi: { update: vi.fn(), exportData: vi.fn(), remove: vi.fn() },
}))
vi.mock('@/features/auth/api/auth.api', async (original) => {
  const actual = await original<typeof import('@/features/auth/api/auth.api')>()
  return { ...actual, authApi: { ...actual.authApi, me: vi.fn() } }
})
vi.mock('@/shared/lib/download', () => ({ saveFile: vi.fn() }))
vi.mock('@/features/store/api/store.api', async (original) => {
  const actual = await original<typeof import('@/features/store/api/store.api')>()
  return { ...actual, storeApi: { ...actual.storeApi, update: vi.fn() } }
})

const problem = (status: number, detail: string) =>
  ApiError.fromResponse(new Response(JSON.stringify({ status, detail }), { status, headers: { 'content-type': 'application/problem+json' } }))

const STORE: Store = {
  id: 's-1',
  name: 'Panadería La Espiga',
  slug: 'panaderia-la-espiga',
  category: { code: 'panaderia', label: 'Panadería y pastelería' },
  whatsapp: '+56912345678',
  primaryColor: null,
  secondaryColor: null,
  paymentMethods: ['efectivo'],
  plan: { code: 'gratuito', name: 'Plan Gratuito', productLimit: 100 },
  products: { total: 1, published: 1 },
  onboardingStatus: 'completo',
  onboardingStep: null,
  activated: true,
}

async function plugins(): Promise<(Plugin | [Plugin, ...unknown[]])[]> {
  const router = await createTestRouter('/cuenta')
  router.addRoute({ path: '/', name: 'landing', component: { render: () => null } })
  return [router, [VueQueryPlugin, { queryClient: createQueryClient() }]]
}

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => vi.clearAllMocks())

describe('StoreCard (criterio 1)', () => {
  it('carga los datos de la tienda, valida y guarda sin cambiar el enlace', async () => {
    vi.mocked(storeApi.update).mockResolvedValue({ ...STORE, name: 'La Espiga de Ñuñoa' })
    const wrapper = mount(StoreCard, { props: { store: STORE }, global: { plugins: await plugins() } })
    expect((wrapper.get('input[name="storeName"]').element as HTMLInputElement).value).toBe('Panadería La Espiga')
    expect((wrapper.get('input[name="whatsapp"]').element as HTMLInputElement).value).toBe('9 1234 5678')
    expect(wrapper.get('[data-store-link]').text()).toContain('/t/panaderia-la-espiga')

    await wrapper.get('input[name="whatsapp"]').setValue('12')
    await wrapper.get('input[value="efectivo"]').setValue(false)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(storeApi.update).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Ingresa un celular chileno de 9 dígitos que empiece con 9.')
    expect(wrapper.text()).toContain('Elige al menos una forma de recibir pagos.')

    await wrapper.get('input[name="storeName"]').setValue('La Espiga de Ñuñoa')
    await wrapper.get('input[name="whatsapp"]').setValue('9 8765 4321')
    await wrapper.get('input[value="transferencia"]').setValue(true)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(storeApi.update).toHaveBeenCalledWith({
      name: 'La Espiga de Ñuñoa',
      category: 'panaderia',
      whatsapp: '9 8765 4321',
      paymentMethods: ['transferencia'],
    })
    expect(wrapper.get('[role="status"]').text()).toBe('Guardamos los datos de tu tienda.')
  })
})

describe('DeleteAccountDialog (criterio 4)', () => {
  async function open() {
    const pluginList = await plugins()
    const wrapper = mount(DeleteAccountDialog, { props: { open: false }, global: { plugins: pluginList } })
    await wrapper.setProps({ open: true })
    return { wrapper, router: pluginList[0] as Awaited<ReturnType<typeof createTestRouter>> }
  }

  it('pide la contraseña y escribir ELIMINAR antes de llamar a la API', async () => {
    const { wrapper } = await open()
    await wrapper.get('form').trigger('submit')
    expect(accountApi.remove).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Ingresa tu contraseña.')
    expect(wrapper.text()).toContain('Escribe ELIMINAR para confirmar.')
  })

  it('con la contraseña incorrecta lo dice en el campo', async () => {
    vi.mocked(accountApi.remove).mockRejectedValue(await problem(401, 'La contraseña no es correcta.'))
    const { wrapper } = await open()
    await wrapper.get('input[name="password"]').setValue('otra')
    await wrapper.get('input[name="confirmation"]').setValue('eliminar')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(accountApi.remove).toHaveBeenCalledWith({ password: 'otra', confirmation: 'eliminar' })
    expect(wrapper.text()).toContain('La contraseña no es correcta.')
  })

  it('al eliminar limpia la sesión y lleva a la landing con el aviso', async () => {
    vi.mocked(accountApi.remove).mockResolvedValue(undefined)
    const session = useSessionStore()
    session.status = 'authenticated'
    session.accessToken = 'token'
    const { wrapper, router } = await open()
    await wrapper.get('input[name="password"]').setValue('pan amasado de la casa')
    await wrapper.get('input[name="confirmation"]').setValue('ELIMINAR')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(session.isAuthenticated).toBe(false)
    expect(session.accessToken).toBeNull()
    expect(router.currentRoute.value.fullPath).toBe('/?cuenta=eliminada')
  })
})

describe('ProfileCard (criterio 1)', () => {
  const USER = { id: 'u-1', name: 'Rosa Pérez', email: 'rosa@laespiga.cl', role: 'admin_tienda' as const }

  it('muestra el correo como texto, valida el nombre y lo guarda también en la sesión', async () => {
    vi.mocked(authApi.me).mockResolvedValue({ user: USER })
    vi.mocked(accountApi.update).mockResolvedValue({ ...USER, name: 'Rosa Pérez Soto' })
    const session = useSessionStore()
    session.user = USER
    const wrapper = mount(ProfileCard, { global: { plugins: await plugins() } })
    await flushPromises()
    expect(wrapper.text()).toContain('rosa@laespiga.cl')
    expect((wrapper.get('input[name="name"]').element as HTMLInputElement).value).toBe('Rosa Pérez')

    await wrapper.get('input[name="name"]').setValue(' R ')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(accountApi.update).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Ingresa tu nombre.')

    await wrapper.get('input[name="name"]').setValue('Rosa Pérez Soto')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(accountApi.update).toHaveBeenCalledWith('Rosa Pérez Soto')
    expect(wrapper.get('[role="status"]').text()).toBe('Guardamos tus datos.')
    expect(session.user?.name).toBe('Rosa Pérez Soto')
  })

  it('un error del servidor se muestra como aviso', async () => {
    vi.mocked(authApi.me).mockResolvedValue({ user: USER })
    vi.mocked(accountApi.update).mockRejectedValue(await problem(409, 'No se pudo guardar.'))
    const wrapper = mount(ProfileCard, { global: { plugins: await plugins() } })
    await flushPromises()
    await wrapper.get('input[name="name"]').setValue('Rosa P.')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('No se pudo guardar.')
  })
})

describe('PrivacyCard (criterio 4)', () => {
  it('descarga el JSON con el nombre que manda la API y abre el diálogo de eliminar', async () => {
    const blob = new Blob(['{}'], { type: 'application/json' })
    vi.mocked(accountApi.exportData).mockResolvedValue({ blob, filename: 'mis-datos-digitalizatupyme-2026-12-21.json' })
    const wrapper = mount(PrivacyCard, { global: { plugins: await plugins() } })
    const [download, remove] = wrapper.findAll('button')
    await download?.trigger('click')
    await flushPromises()
    expect(saveFile).toHaveBeenCalledWith(blob, 'mis-datos-digitalizatupyme-2026-12-21.json')

    await remove?.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('¿Eliminar tu cuenta?')
  })

  it('si la descarga falla lo avisa', async () => {
    vi.mocked(accountApi.exportData).mockRejectedValue(new Error('red'))
    const wrapper = mount(PrivacyCard, { global: { plugins: await plugins() } })
    await wrapper.findAll('button')[0]?.trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('No pudimos preparar tus datos. Intenta nuevamente.')
  })
})
