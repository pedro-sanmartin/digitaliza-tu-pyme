import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/app/http/api-error'
import { authApi } from '@/features/auth'
import { useSessionStore } from '@/stores/session'
import RegisterForm from './RegisterForm.vue'

const Empty = { render: () => null }
const USER = { id: 'u-1', name: 'Rosa Pérez', email: 'rosa@pyme.cl', role: 'admin_tienda' as const }

const problem = (status: number, body: Record<string, unknown>) =>
  ApiError.fromResponse(
    new Response(JSON.stringify({ status, ...body }), { status, headers: { 'content-type': 'application/problem+json' } }),
  )

async function setup() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: RegisterForm },
      { path: '/onboarding', component: Empty },
      { path: '/terminos', component: Empty },
      { path: '/privacidad', component: Empty },
    ],
  })
  await router.push('/')
  await router.isReady()
  const wrapper = mount(RegisterForm, { global: { plugins: [router] }, attachTo: document.body })
  return { wrapper, router }
}

type Wrapper = Awaited<ReturnType<typeof setup>>['wrapper']

async function fill(wrapper: Wrapper, values: { name?: string; email?: string; password?: string; accept?: boolean }) {
  await wrapper.get('input[name="name"]').setValue(values.name ?? 'Rosa Pérez')
  await wrapper.get('input[name="email"]').setValue(values.email ?? 'rosa@pyme.cl')
  await wrapper.get('input[name="password"]').setValue(values.password ?? 'pan amasado del sur')
  if (values.accept ?? true) await wrapper.get('input[name="acceptPrivacy"]').setValue(true)
}

async function submit(wrapper: Wrapper) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

const submitButton = (wrapper: Wrapper) => wrapper.get('button[type="submit"]')

describe('RegisterForm', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('el botón queda deshabilitado hasta aceptar los Términos y la Privacidad, y lo explica (criterio 2)', async () => {
    const { wrapper } = await setup()
    const consent = wrapper.get('input[name="acceptPrivacy"]')
    expect((consent.element as HTMLInputElement).checked).toBe(false)
    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()
    expect(submitButton(wrapper).attributes('aria-describedby')).toBe('consent-hint')
    expect(wrapper.get('#consent-hint').text()).toContain('Acepta los Términos y la Política de privacidad')

    await consent.setValue(true)
    expect(submitButton(wrapper).attributes('disabled')).toBeUndefined()
    expect(wrapper.find('#consent-hint').exists()).toBe(false)
    wrapper.unmount()
  })

  it('los enlaces legales abren en otra pestaña sin perder lo escrito', async () => {
    const { wrapper } = await setup()
    const links = wrapper.findAll('label[for="accept-privacy"] a')
    expect(links.map((link) => link.attributes('href'))).toEqual(['/terminos', '/privacidad'])
    for (const link of links) {
      expect(link.attributes('target')).toBe('_blank')
      expect(link.attributes('rel')).toContain('noopener')
      expect(link.text()).toContain('se abre en otra pestaña')
    }
    wrapper.unmount()
  })

  it('valida en el cliente sin llamar a la API y enfoca el primer campo con error (criterio 4)', async () => {
    const register = vi.spyOn(authApi, 'register')
    const { wrapper } = await setup()
    await fill(wrapper, { name: ' ', email: 'no-es-correo', password: 'corta' })
    await submit(wrapper)
    expect(register).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Ingresa tu nombre.')
    expect(wrapper.text()).toContain('Ingresa un correo válido.')
    expect(wrapper.text()).toContain('Debe tener al menos 8 caracteres.')
    const nameInput = wrapper.get('input[name="name"]')
    expect(document.activeElement).toBe(nameInput.element)
    // El error queda asociado al campo (aria-describedby → texto del error).
    const describedBy = nameInput.attributes('aria-describedby') ?? ''
    expect(document.getElementById(describedBy.split(' ').at(-1) ?? '')?.textContent).toContain('Ingresa tu nombre.')
    wrapper.unmount()
  })

  it('cuenta los caracteres, no los bytes: 8 letras con tildes bastan', async () => {
    vi.spyOn(authApi, 'register').mockResolvedValue({ accessToken: 't', expiresIn: 900, user: USER })
    const { wrapper } = await setup()
    await fill(wrapper, { password: 'ñandúñan' })
    await submit(wrapper)
    expect(wrapper.text()).not.toContain('Debe tener al menos')
    wrapper.unmount()
  })

  it('registro correcto: envía el consentimiento, inicia la sesión y va al onboarding (criterio 3)', async () => {
    const register = vi.spyOn(authApi, 'register').mockResolvedValue({ accessToken: 't', expiresIn: 900, user: USER })
    const { wrapper, router } = await setup()
    await fill(wrapper, { name: '  Rosa Pérez ', email: ' rosa@pyme.cl ' })
    await submit(wrapper)
    expect(register).toHaveBeenCalledWith({
      name: 'Rosa Pérez',
      email: 'rosa@pyme.cl',
      password: 'pan amasado del sur',
      acceptPrivacy: true,
    })
    expect(useSessionStore().isAuthenticated).toBe(true)
    expect(router.currentRoute.value.path).toBe('/onboarding')
    wrapper.unmount()
  })

  it('muestra los errores del servidor en su campo (422) y enfoca el primero', async () => {
    vi.spyOn(authApi, 'register').mockRejectedValue(
      await problem(422, {
        detail: 'Revisa los campos marcados.',
        errors: [
          { path: 'password', message: 'Es una contraseña muy común. Elige otra menos predecible.', code: 'custom' },
          { path: 'acceptPrivacy', message: 'Debes aceptar los Términos y la Política de privacidad.', code: 'invalid_value' },
        ],
      }),
    )
    const { wrapper } = await setup()
    await fill(wrapper, { password: 'password123' })
    await submit(wrapper)
    expect(wrapper.text()).toContain('Es una contraseña muy común.')
    expect(wrapper.get('#consent-error').text()).toContain('Debes aceptar')
    expect(wrapper.get('input[name="acceptPrivacy"]').attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(wrapper.get('input[name="password"]').element)
    wrapper.unmount()
  })

  it('correo ya registrado (409): el mensaje va en el campo de correo', async () => {
    const detail = 'Ya existe una cuenta con ese correo. Inicia sesión o usa otro correo.'
    vi.spyOn(authApi, 'register').mockRejectedValue(await problem(409, { detail }))
    const { wrapper } = await setup()
    await fill(wrapper, {})
    await submit(wrapper)
    const email = wrapper.get('input[name="email"]')
    expect(email.attributes('aria-invalid')).toBe('true')
    expect(wrapper.text()).toContain(detail)
    expect(document.activeElement).toBe(email.element)
    wrapper.unmount()
  })

  it('límite de intentos (429) y errores de red: aviso general enfocado, sin perder lo escrito', async () => {
    const detail = 'Demasiados intentos. Intenta nuevamente en 60 minutos.'
    const register = vi.spyOn(authApi, 'register').mockRejectedValueOnce(await problem(429, { detail }))
    const { wrapper } = await setup()
    await fill(wrapper, {})
    await submit(wrapper)
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain(detail)
    expect(document.activeElement).toBe(alert.element)
    expect((wrapper.get('input[name="email"]').element as HTMLInputElement).value).toBe('rosa@pyme.cl')

    register.mockRejectedValueOnce(ApiError.network())
    await submit(wrapper)
    expect(wrapper.get('[role="alert"]').text()).toContain('No pudimos conectar con el servidor')

    register.mockRejectedValueOnce(new Error('inesperado'))
    await submit(wrapper)
    expect(wrapper.get('[role="alert"]').text()).toContain('Tuvimos un problema')
    wrapper.unmount()
  })

  it('mientras envía, el botón muestra "Creando tu cuenta…" y no envía dos veces', async () => {
    let resolve: (value: Awaited<ReturnType<typeof authApi.register>>) => void = () => {}
    const register = vi.spyOn(authApi, 'register').mockReturnValue(
      new Promise((done) => {
        resolve = done
      }),
    )
    const { wrapper } = await setup()
    await fill(wrapper, {})
    await wrapper.get('form').trigger('submit')
    await wrapper.get('form').trigger('submit')
    expect(register).toHaveBeenCalledTimes(1)
    expect(submitButton(wrapper).text()).toContain('Creando tu cuenta…')
    expect(submitButton(wrapper).attributes('aria-busy')).toBe('true')
    resolve({ accessToken: 't', expiresIn: 900, user: USER })
    await flushPromises()
    wrapper.unmount()
  })

  it('al marcar la casilla desaparece su error', async () => {
    vi.spyOn(authApi, 'register').mockRejectedValue(
      await problem(422, {
        detail: 'Revisa los campos marcados.',
        errors: [{ path: 'acceptPrivacy', message: 'Debes aceptar los Términos y la Política de privacidad.', code: 'x' }],
      }),
    )
    const { wrapper } = await setup()
    await fill(wrapper, {})
    await submit(wrapper)
    expect(wrapper.find('#consent-error').exists()).toBe(true)
    await wrapper.get('input[name="acceptPrivacy"]').setValue(false)
    await wrapper.get('input[name="acceptPrivacy"]').setValue(true)
    expect(wrapper.find('#consent-error').exists()).toBe(false)
    wrapper.unmount()
  })
})
