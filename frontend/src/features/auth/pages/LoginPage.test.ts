import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/app/http/api-error'
import { authApi } from '../api/auth.api'
import LoginPage from './LoginPage.vue'

const Empty = { render: () => null }
const USER = { id: 'u-1', name: 'Rosa', email: 'rosa@pyme.cl', role: 'admin_tienda' as const }

const problem = (status: number, body: Record<string, unknown>) =>
  ApiError.fromResponse(
    new Response(JSON.stringify({ status, ...body }), { status, headers: { 'content-type': 'application/problem+json' } }),
  )

async function setup(path = '/login') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Empty },
      { path: '/login', name: 'login', component: LoginPage },
      { path: '/dashboard', component: Empty },
      { path: '/pedidos', component: Empty },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(LoginPage, { global: { plugins: [router] }, attachTo: document.body })
  return { wrapper, router }
}

async function submit(wrapper: Awaited<ReturnType<typeof setup>>['wrapper'], email: string, password: string) {
  await wrapper.get('input[type="email"]').setValue(email)
  await wrapper.get('input[name="password"]').setValue(password)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('LoginPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
  })

  it('valida en el cliente sin llamar a la API y enfoca el primer campo con error', async () => {
    const login = vi.spyOn(authApi, 'login')
    const { wrapper } = await setup()
    await submit(wrapper, 'no-es-correo', '')
    expect(login).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Ingresa un correo válido.')
    expect(wrapper.text()).toContain('Ingresa tu contraseña.')
    expect(document.activeElement).toBe(wrapper.get('input[type="email"]').element)
    wrapper.unmount()
  })

  it('login correcto lleva al dashboard o al redirect interno', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue({ accessToken: 't', expiresIn: 900, user: USER })
    const first = await setup()
    await submit(first.wrapper, ' rosa@pyme.cl ', 'pan amasado')
    expect(authApi.login).toHaveBeenCalledWith({ email: 'rosa@pyme.cl', password: 'pan amasado' })
    expect(first.router.currentRoute.value.fullPath).toBe('/dashboard')
    first.wrapper.unmount()

    setActivePinia(createPinia())
    const second = await setup('/login?redirect=%2Fpedidos')
    await submit(second.wrapper, 'rosa@pyme.cl', 'pan amasado')
    expect(second.router.currentRoute.value.fullPath).toBe('/pedidos')
    second.wrapper.unmount()
  })

  it('ignora un redirect externo', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue({ accessToken: 't', expiresIn: 900, user: USER })
    const { wrapper, router } = await setup('/login?redirect=https%3A%2F%2Fmalicioso.example')
    await submit(wrapper, 'rosa@pyme.cl', 'pan amasado')
    expect(router.currentRoute.value.fullPath).toBe('/dashboard')
    wrapper.unmount()
  })

  it('401: mensaje de la API, conserva el correo y borra la contraseña', async () => {
    vi.spyOn(authApi, 'login').mockRejectedValue(await problem(401, { detail: 'Correo o contraseña incorrectos.' }))
    const { wrapper } = await setup()
    await submit(wrapper, 'rosa@pyme.cl', 'mala')
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toBe('Correo o contraseña incorrectos.')
    expect(document.activeElement).toBe(alert.element)
    expect((wrapper.get('input[type="email"]').element as HTMLInputElement).value).toBe('rosa@pyme.cl')
    expect((wrapper.get('input[name="password"]').element as HTMLInputElement).value).toBe('')
    wrapper.unmount()
  })

  it('429: muestra el bloqueo con los minutos de la API', async () => {
    const detail = 'Hiciste demasiados intentos. Intenta nuevamente en 5 minutos.'
    vi.spyOn(authApi, 'login').mockRejectedValue(await problem(429, { detail }))
    const { wrapper } = await setup()
    await submit(wrapper, 'rosa@pyme.cl', 'x')
    expect(wrapper.get('[role="alert"]').text()).toBe(detail)
    wrapper.unmount()
  })

  it('sin conexión: mensaje de red', async () => {
    vi.spyOn(authApi, 'login').mockRejectedValue(ApiError.network())
    const { wrapper } = await setup()
    await submit(wrapper, 'rosa@pyme.cl', 'x')
    expect(wrapper.get('[role="alert"]').text()).toContain('No pudimos conectar con el servidor')
    wrapper.unmount()
  })

  it('422: errores por campo', async () => {
    vi.spyOn(authApi, 'login').mockRejectedValue(
      await problem(422, { detail: 'Revisa los campos marcados.', errors: [{ path: 'email', message: 'El correo es demasiado largo.', code: 'too_big' }] }),
    )
    const { wrapper } = await setup()
    await submit(wrapper, 'rosa@pyme.cl', 'x')
    expect(wrapper.text()).toContain('El correo es demasiado largo.')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('no envía dos veces mientras carga', async () => {
    let resolve: (value: Awaited<ReturnType<typeof authApi.login>>) => void = () => {}
    vi.spyOn(authApi, 'login').mockReturnValue(new Promise((done) => (resolve = done)))
    const { wrapper } = await setup()
    await wrapper.get('input[type="email"]').setValue('rosa@pyme.cl')
    await wrapper.get('input[name="password"]').setValue('x')
    await wrapper.get('form').trigger('submit')
    await wrapper.get('form').trigger('submit')
    expect(authApi.login).toHaveBeenCalledTimes(1)
    expect(wrapper.get('button[type="submit"]').attributes('aria-busy')).toBe('true')
    resolve({ accessToken: 't', expiresIn: 900, user: USER })
    await flushPromises()
    wrapper.unmount()
  })

  it('muestra el aviso de sesión vencida y permite ver la contraseña', async () => {
    const { wrapper } = await setup('/login?expired=1')
    expect(wrapper.get('[role="status"]').text()).toBe('Tu sesión expiró. Vuelve a iniciar sesión.')
    const password = wrapper.get('input[name="password"]')
    expect(password.attributes('type')).toBe('password')
    await wrapper.get('input[type="checkbox"]').setValue(true)
    expect(password.attributes('type')).toBe('text')
    expect(password.attributes('autocomplete')).toBe('current-password')
    wrapper.unmount()
  })
})
