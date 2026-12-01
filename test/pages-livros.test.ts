import { describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'

import LivrosPage from '~/pages/livros/index.vue'
import BookPage from '~/pages/livros/[slug].vue'
import { booksFixture } from './fixtures/books'

// useHead aplica as tags no <head> do happy-dom de forma assíncrona.
async function readHead() {
  await nextTick()
  await new Promise(resolve => setTimeout(resolve, 60))
  const meta = (selector: string) =>
    document.querySelector<HTMLMetaElement>(selector)?.content ?? null

  return {
    title: document.title,
    canonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? null,
    ogTitle: meta('meta[property="og:title"]'),
    ogUrl: meta('meta[property="og:url"]'),
  }
}

// Seam 3 (componente): página /livros (a antiga home). Blackbox — assert no
// que o usuário vê (títulos, links), nunca em estado interno do componente.
// A página faz useFetch('/api/books'); no ambiente 'nuxt' (happy-dom) não há
// backend, então mockamos a REDE e deixamos o useFetch real consumir.
registerEndpoint('/api/books', () => booksFixture)
registerEndpoint('/api/books/la-calamita', () => booksFixture[2])

describe('página Livros', () => {
  it('renderiza o título', async () => {
    const wrapper = await mountSuspended(LivrosPage)
    expect(wrapper.find('.home-page__title').text()).toBe('Dasha Cave')
  })

  it('tem páginas internas para todos os livros', async () => {
    const wrapper = await mountSuspended(LivrosPage)
    const links = wrapper.findAll('a')
    const hrefs = links.map(l => l.attributes('href'))
    expect(hrefs).toContain('/livros/eu-fui-uma-boa-garota')
    expect(hrefs).toContain('/livros/trick-me')
    expect(hrefs).toContain('/livros/la-calamita')
    expect(hrefs).toContain('/livros/afrodite')
    expect(hrefs).toContain('/livros/o-parque-dos-pecados')
  })

  it('exibe textos alternativos nas imagens (acessibilidade)', async () => {
    const wrapper = await mountSuspended(LivrosPage)
    const imgs = wrapper.findAll('img')
    expect(imgs.length).toBeGreaterThan(0)
    for (const img of imgs) {
      expect(img.attributes('alt')).toBeTruthy()
    }
  })

  it('usa o mesmo cabeçalho separado do blog: avatar, títulos, bio e links', async () => {
    const wrapper = await mountSuspended(LivrosPage)
    const html = wrapper.html()
    const indexOf = (selector: string) => html.indexOf(selector)

    expect(wrapper.find('.site-identity').exists()).toBe(true)
    expect(indexOf('home-page__portrait-wrap')).toBeLessThan(indexOf('home-page__title'))
    expect(indexOf('home-page__title')).toBeLessThan(indexOf('home-page__subtitle'))
    expect(indexOf('home-page__subtitle')).toBeLessThan(indexOf('home-page__bio'))
    expect(indexOf('home-page__bio')).toBeLessThan(indexOf('home-page__navigation'))
    expect(indexOf('home-page__navigation')).toBeLessThan(indexOf('home-page__books'))
  })

  it('navega para o blog pelo cabeçalho', async () => {
    const wrapper = await mountSuspended(LivrosPage)
    const blogLink = wrapper
      .findAll('.home-page__link')
      .find(link => link.text().includes('Blog'))

    expect(blogLink?.attributes('href')).toBe('/blog')
  })

  it('publica metadados únicos com canonical e Open Graph', async () => {
    await mountSuspended(LivrosPage)
    const head = await readHead()

    expect(head.title).toBe('Livros | Dasha Cave')
    expect(head.canonical).toBe('https://dashacave.com.br/livros')
    expect(head.ogTitle).toBe('Livros | Dasha Cave')
    expect(head.ogUrl).toBe('https://dashacave.com.br/livros')
  })
})

describe('rota raiz', () => {
  it('redireciona / para /blog', () => {
    const router = useRouter()
    const record = router.getRoutes().find(route => route.path === '/')

    expect(record?.redirect).toBe('/blog')
  })
})

// O "Voltar" precisa respeitar a origem da navegação: quem chegou pelo
// carrossel do /blog deve voltar para /blog, não para /livros.
describe('página de livro', () => {
  it('usa um botão de voltar em vez de um link fixo para /livros', async () => {
    const wrapper = await mountSuspended(BookPage, { route: '/livros/la-calamita' })
    const back = wrapper.find('.book-page__back')

    expect(back.element.tagName).toBe('BUTTON')
    expect(wrapper.findAll('a[href="/livros"]')).toHaveLength(0)
  })

  it('volta para a página anterior quando existe histórico', async () => {
    const router = useRouter()
    const wrapper = await mountSuspended(BookPage, { route: '/livros/la-calamita' })

    await router.push('/blog')
    await router.push('/livros/la-calamita')
    expect(router.options.history.state.back).toBe('/blog')

    const back = vi.spyOn(router, 'back').mockImplementation(() => {})
    await wrapper.find('.book-page__back').trigger('click')

    expect(back).toHaveBeenCalledTimes(1)
    back.mockRestore()
  })

  it('cai em /livros quando não há página anterior', async () => {
    const router = useRouter()
    const wrapper = await mountSuspended(BookPage, { route: '/livros/la-calamita' })

    const state = router.options.history.state as { back?: string | null }
    const previous = state.back
    state.back = null

    const back = vi.spyOn(router, 'back').mockImplementation(() => {})
    await wrapper.find('.book-page__back').trigger('click')

    expect(back).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/livros'))

    back.mockRestore()
    state.back = previous
  })
})
