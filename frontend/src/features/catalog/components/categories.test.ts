import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Plugin } from 'vue'
import { ApiError } from '@/app/http'
import { createQueryClient } from '@/app/query'
import { createTestRouter } from '@/shared/testing/router'
import { catalogApi, type Category } from '../api/catalog.api'
import CategoriesDialog from './CategoriesDialog.vue'
import CategoryField from './CategoryField.vue'

vi.mock('../api/catalog.api', async (original) => ({
  ...(await original<typeof import('../api/catalog.api')>()),
  catalogApi: { categories: vi.fn(), createCategory: vi.fn(), renameCategory: vi.fn(), removeCategory: vi.fn() },
}))

const CATEGORIES: Category[] = [
  { id: 1, name: 'Panes', productCount: 1 },
  { id: 2, name: 'Pastelería', productCount: 4 },
]

async function plugins(): Promise<(Plugin | [Plugin, ...unknown[]])[]> {
  return [await createTestRouter('/productos'), [VueQueryPlugin, { queryClient: createQueryClient() }]]
}

const problem = (status: number, detail: string, errors?: { path: string; message: string }[]) =>
  ApiError.fromResponse(
    new Response(JSON.stringify({ status, detail, ...(errors ? { errors } : {}) }), {
      status,
      headers: { 'content-type': 'application/problem+json' },
    }),
  )

const button = (wrapper: VueWrapper, text: string) => wrapper.findAll('button').find((item) => item.text() === text)

afterEach(() => vi.clearAllMocks())

describe('CategoriesDialog (decisión 7 de 2A-2)', () => {
  const mountDialog = async () => {
    const wrapper = mount(CategoriesDialog, { props: { open: false }, global: { plugins: await plugins() } })
    await wrapper.setProps({ open: true })
    await flushPromises()
    return wrapper
  }

  it('lista las categorías, valida y renombra', async () => {
    vi.mocked(catalogApi.categories).mockResolvedValue(CATEGORIES)
    vi.mocked(catalogApi.renameCategory).mockResolvedValue({ id: 1, name: 'Panadería', productCount: 1 })
    const wrapper = await mountDialog()
    expect(wrapper.text()).toContain('1 producto')
    expect(wrapper.text()).toContain('4 productos')

    await wrapper.get('button[aria-label="Renombrar Panes"]').trigger('click')
    const input = wrapper.get('input[name="categoryName"]')
    expect((input.element as HTMLInputElement).value).toBe('Panes')

    await input.setValue('P')
    await wrapper.get('button[aria-label="Guardar nombre"]').trigger('click')
    expect(wrapper.get('[role="alert"]').text()).toBe('El nombre debe tener al menos 2 caracteres.')

    await input.setValue('Panes')
    await wrapper.get('button[aria-label="Guardar nombre"]').trigger('click')
    expect(catalogApi.renameCategory).not.toHaveBeenCalled()
    expect(wrapper.find('input[name="categoryName"]').exists()).toBe(false)

    await wrapper.get('button[aria-label="Renombrar Panes"]').trigger('click')
    await wrapper.get('input[name="categoryName"]').setValue('Panadería')
    await wrapper.get('input[name="categoryName"]').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(catalogApi.renameCategory).toHaveBeenCalledWith(1, 'Panadería')
    expect(wrapper.text()).toContain('Categoría renombrada a "Panadería".')
  })

  it('el nombre repetido muestra el error del campo y se puede cancelar', async () => {
    vi.mocked(catalogApi.categories).mockResolvedValue(CATEGORIES)
    vi.mocked(catalogApi.renameCategory).mockRejectedValue(
      await problem(409, 'Conflicto', [{ path: 'name', message: 'Ya tienes una categoría con ese nombre.' }]),
    )
    const wrapper = await mountDialog()
    await wrapper.get('button[aria-label="Renombrar Panes"]').trigger('click')
    await wrapper.get('input[name="categoryName"]').setValue('Pastelería')
    await wrapper.get('button[aria-label="Guardar nombre"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('Ya tienes una categoría con ese nombre.')

    await wrapper.get('button[aria-label="Cancelar"]').trigger('click')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('confirma antes de borrar y avisa cuántos productos quedan sin categoría', async () => {
    vi.mocked(catalogApi.categories).mockResolvedValue(CATEGORIES)
    vi.mocked(catalogApi.removeCategory).mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce(undefined)
    const wrapper = await mountDialog()
    await wrapper.get('button[aria-label="Borrar Pastelería"]').trigger('click')
    expect(wrapper.text()).toContain('¿Borrar "Pastelería"? Sus 4 productos quedarán sin categoría.')

    await button(wrapper, 'Borrar categoría')?.trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('Tuvimos un problema. Intenta nuevamente.')

    await button(wrapper, 'Borrar categoría')?.trigger('click')
    await flushPromises()
    expect(catalogApi.removeCategory).toHaveBeenLastCalledWith(2)
    expect(wrapper.text()).toContain('Borraste la categoría "Pastelería".')
  })

  it('sin categorías lo explica y un error de carga ofrece reintentar', async () => {
    vi.mocked(catalogApi.categories).mockResolvedValueOnce([])
    const empty = await mountDialog()
    expect(empty.text()).toContain('Todavía no tienes categorías.')

    vi.mocked(catalogApi.categories).mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce(CATEGORIES)
    const failed = await mountDialog()
    expect(failed.text()).toContain('No pudimos cargar tus categorías.')
    await button(failed, 'Reintentar')?.trigger('click')
    await flushPromises()
    expect(failed.text()).toContain('Pastelería')
  })
})

describe('CategoryField (decisión 7 de 2A-2)', () => {
  const mountField = async (modelValue = '') => {
    const wrapper = mount(CategoryField, {
      props: { modelValue, 'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }) },
      global: { plugins: await plugins() },
      attachTo: document.body,
    })
    await flushPromises()
    return wrapper
  }

  it('ofrece "Sin categoría", las categorías y "+ Nueva categoría"', async () => {
    vi.mocked(catalogApi.categories).mockResolvedValue(CATEGORIES)
    const wrapper = await mountField('2')
    const options = wrapper.findAll('select[name="categoryId"] option').map((option) => option.text())
    expect(options).toEqual(['Sin categoría', 'Panes', 'Pastelería', '+ Nueva categoría'])

    await wrapper.get('select[name="categoryId"]').setValue('1')
    expect(wrapper.props('modelValue')).toBe('1')
    wrapper.unmount()
  })

  it('crea una categoría en el momento, valida el nombre y la deja elegida', async () => {
    vi.mocked(catalogApi.categories).mockResolvedValue(CATEGORIES)
    vi.mocked(catalogApi.createCategory)
      .mockRejectedValueOnce(await problem(422, 'Datos inválidos', [{ path: 'name', message: 'Ya existe.' }]))
      .mockResolvedValueOnce({ id: 7, name: 'Empanadas', productCount: 0 })
    const wrapper = await mountField()
    await wrapper.get('select[name="categoryId"]').setValue('__nueva__')
    await flushPromises()
    const input = wrapper.get('input[name="newCategory"]')
    expect(document.activeElement).toBe(input.element)

    await input.setValue('E')
    await button(wrapper, 'Crear categoría')?.trigger('click')
    expect(wrapper.text()).toContain('El nombre debe tener al menos 2 caracteres.')

    await input.setValue('Empanadas')
    await button(wrapper, 'Crear categoría')?.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Ya existe.')

    vi.mocked(catalogApi.categories).mockResolvedValue([...CATEGORIES, { id: 7, name: 'Empanadas', productCount: 0 }])
    await input.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(catalogApi.createCategory).toHaveBeenLastCalledWith('Empanadas')
    expect(wrapper.props('modelValue')).toBe('7')
    expect(wrapper.find('input[name="newCategory"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('cancelar vuelve a la categoría anterior y "Administrar" abre el diálogo', async () => {
    vi.mocked(catalogApi.categories).mockResolvedValue(CATEGORIES)
    const wrapper = await mountField('1')
    await wrapper.get('select[name="categoryId"]').setValue('__nueva__')
    await button(wrapper, 'Cancelar')?.trigger('click')
    await flushPromises()
    expect(wrapper.find('input[name="newCategory"]').exists()).toBe(false)
    expect((wrapper.get('select[name="categoryId"]').element as HTMLSelectElement).value).toBe('1')
    expect(wrapper.props('modelValue')).toBe('1')

    await wrapper.findAll('button').find((item) => item.text().includes('Administrar categorías'))?.trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('Renombra o borra tus categorías.')
    wrapper.unmount()
  })

  it('si la categoría elegida ya no existe, el producto queda sin categoría', async () => {
    vi.mocked(catalogApi.categories).mockResolvedValue(CATEGORIES)
    const wrapper = await mountField('99')
    expect(wrapper.props('modelValue')).toBe('')
    wrapper.unmount()
  })
})
