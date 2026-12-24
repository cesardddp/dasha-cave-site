import { beforeEach, describe, expect, it, vi } from 'vitest'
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
registerEndpoint('/api/books/eu-fui-uma-boa-garota', () => booksFixture[0])

// Livro com conteúdos extras: um post do blog e um link externo.
const bookWithExtras = {
  ...booksFixture[1]!,
  extras: [
    {
      kind: 'post' as const,
      title: 'Capítulo bônus',
      description: 'Um capítulo extra publicado no blog.',
      postSlug: 'extra-do-trick-me',
      url: null,
    },
    {
      kind: 'link' as const,
      title: 'Playlist da trilha sonora',
      description: '',
      postSlug: null,
      url: 'https://example.com/playlist',
    },
  ],
}
registerEndpoint('/api/books/trick-me', () => bookWithExtras)

// Posts associados ao livro: a página consulta /api/posts?bookSlug=<slug>.
let relatedPosts: Record<string, unknown>[] = []
registerEndpoint('/api/posts', () => relatedPosts)

describe('página Livros', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('renderiza o título', async () => {
    const wrapper = await mountSuspended(LivrosPage)
    expect(wrapper.find('.home-page__title').text()).toBe('Dasha Cave')
  })

  it('tem páginas internas para todos os livros', async () => {
    window.localStorage.setItem('livros:view', 'estante')
    const wrapper = await mountSuspended(LivrosPage)
    const links = wrapper.findAll('a')
    const hrefs = links.map(l => l.attributes('href'))
    expect(hrefs).toContain('/livros/eu-fui-uma-boa-garota')
    expect(hrefs).toContain('/livros/trick-me')
    expect(hrefs).toContain('/livros/la-calamita')
    expect(hrefs).toContain('/livros/afrodite')
    expect(hrefs).toContain('/livros/o-parque-dos-pecados')
  })

  it('oculta os avisos de pré-venda sem tirar o livro da estante', async () => {
    window.localStorage.setItem('livros:view', 'estante')
    const wrapper = await mountSuspended(LivrosPage)

    expect(wrapper.findAll('.home-page__launch-badge')).toHaveLength(0)
    expect(wrapper.findAll('a[href="/livros/eu-fui-uma-boa-garota"]')).toHaveLength(2)
    expect(wrapper.text()).not.toContain('Pré-venda')
  })

  it('oculta o detalhe de pré-venda no carrossel e mantém os demais detalhes', async () => {
    window.localStorage.setItem('livros:view', 'carrossel')
    const wrapper = await mountSuspended(LivrosPage)

    expect(wrapper.find('.home-page__carousel-title').text()).toBe('Eu Fui uma Boa Garota?')
    expect(wrapper.find('.home-page__carousel-details').text()).toBe('Detalhe')
    expect(wrapper.find('.home-page__carousel-cta').attributes('href'))
      .toBe('/livros/eu-fui-uma-boa-garota')
    expect(wrapper.text()).not.toContain('Pré-venda')
  })

  it('oculta os detalhes de pré-venda na ficha e mantém o livro e a compra acessíveis', async () => {
    const wrapper = await mountSuspended(BookPage, { route: '/livros/eu-fui-uma-boa-garota' })

    expect(wrapper.find('.book-page__title').text()).toBe('Eu Fui uma Boa Garota?')
    expect(wrapper.find('.book-page__details').text()).toBe('Detalhe')
    expect(wrapper.text()).not.toContain('Pré-venda')
    expect(wrapper.find('.book-page__amazon').attributes('href'))
      .toBe('https://example.com/eu-fui-uma-boa-garota')
  })

  it('exibe textos alternativos nas imagens (acessibilidade)', async () => {
    const wrapper = await mountSuspended(LivrosPage)
    const imgs = wrapper.findAll('img')
    expect(imgs.length).toBeGreaterThan(0)
    for (const img of imgs) {
      expect(img.attributes('alt')).toBeTruthy()
    }
  })

  it('usa o mesmo cabeçalho separado do blog: avatar, títulos e links', async () => {
    const wrapper = await mountSuspended(LivrosPage)
    const html = wrapper.html()
    const indexOf = (selector: string) => html.indexOf(selector)

    expect(wrapper.find('.site-identity').exists()).toBe(true)
    expect(indexOf('home-page__portrait-wrap')).toBeLessThan(indexOf('home-page__title'))
    expect(indexOf('home-page__title')).toBeLessThan(indexOf('home-page__subtitle'))
    expect(indexOf('home-page__subtitle')).toBeLessThan(indexOf('home-page__navigation'))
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

// As visualizações do catálogo trocam só em runtime: nenhuma rota nova,
// nenhum reload. O seletor flutuante escolhe qual layout fica no DOM.
describe('visualizações do catálogo', () => {
  const VIEW_STORAGE_KEY = 'livros:view'

  beforeEach(() => {
    window.localStorage.clear()
  })

  const switcherButtons = (wrapper: Awaited<ReturnType<typeof mountSuspended>>) =>
    wrapper.findAll('.book-view-switcher__button')

  async function selectView(label: string) {
    const wrapper = await mountSuspended(LivrosPage)
    const button = switcherButtons(wrapper).find(item => item.text() === label)
    await button!.trigger('click')
    return wrapper
  }

  it('oferece as três visualizações e começa no carrossel', async () => {
    const wrapper = await mountSuspended(LivrosPage)
    const buttons = switcherButtons(wrapper)

    expect(buttons).toHaveLength(3)
    expect(buttons.map(button => button.text())).toEqual([
      'Estante',
      'Lista',
      'Carrossel',
    ])
    expect(buttons[2]?.attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('.home-page__books--carrossel').exists()).toBe(true)
    expect(wrapper.find('.home-page__books--mobile').exists()).toBe(false)
  })

  it('troca para a lista com sinopse de todos os livros', async () => {
    const wrapper = await selectView('Lista')

    const items = wrapper.findAll('.home-page__list-item')
    expect(items).toHaveLength(booksFixture.length)
    expect(items[0]!.find('.home-page__list-title').text()).toBe(booksFixture[0]!.title)
    expect(items[0]!.find('.home-page__list-synopsis').text().length).toBeGreaterThan(0)
  })

  it('troca para o carrossel grande com o conteúdo completo do livro', async () => {
    const wrapper = await selectView('Carrossel')

    expect(wrapper.find('.home-page__carousel-title').text()).toBe(booksFixture[0]!.title)
    expect(wrapper.find('.home-page__carousel-synopsis').text()).toBe(
      booksFixture[0]!.synopsis.join(' '),
    )
    expect(wrapper.findAll('.home-page__carousel-dot')).toHaveLength(booksFixture.length)

    // As capas laterais centralizam o livro vizinho sem sair da página.
    await wrapper.findAll('.home-page__carousel-slide--next .home-page__carousel-cover')[0]!
      .trigger('click')
    expect(wrapper.find('.home-page__carousel-title').text()).toBe(booksFixture[1]!.title)

    await wrapper.findAll('.home-page__carousel-dot')[2]!.trigger('click')
    expect(wrapper.find('.home-page__carousel-title').text()).toBe(booksFixture[2]!.title)
  })

  it('revela a descrição sobre a capa e alterna visibilidade no clique', async () => {
    const wrapper = await selectView('Carrossel')

    const overlay = () => wrapper.find('.home-page__carousel-overlay')
    const cover = () => wrapper.find('.home-page__carousel-cover--active')

    // Invisível por padrão; só o clique a revela.
    expect(overlay().classes()).toContain('home-page__carousel-overlay--auto')
    expect(cover().attributes('aria-expanded')).toBe('false')

    await cover().trigger('click')
    expect(overlay().classes()).toContain('home-page__carousel-overlay--open')
    expect(cover().attributes('aria-expanded')).toBe('true')

    await cover().trigger('click')
    expect(overlay().classes()).toContain('home-page__carousel-overlay--closed')
    expect(cover().attributes('aria-expanded')).toBe('false')

    // Trocar de livro devolve o estado inicial (auto).
    await wrapper.findAll('.home-page__carousel-slide--next .home-page__carousel-cover')[0]!
      .trigger('click')
    expect(overlay().classes()).toContain('home-page__carousel-overlay--auto')
  })

  it('mantém a descrição sozinha visível até o usuário interagir', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = await selectView('Carrossel')
      const overlay = () => wrapper.find('.home-page__carousel-overlay')

      expect(overlay().classes()).toContain('home-page__carousel-overlay--peek')

      // O aviso não se recolhe sozinho: só a interação o dispensa.
      await vi.advanceTimersByTimeAsync(10_000)
      expect(overlay().classes()).toContain('home-page__carousel-overlay--peek')

      // Trocar de livro mantém a ficha visível, já revelada.
      await wrapper.findAll('.home-page__carousel-slide--next .home-page__carousel-cover')[0]!
        .trigger('click')
      expect(overlay().classes()).toContain('home-page__carousel-overlay--peek')

      // O clique do usuário cancela o aviso e fecha a ficha, já que ela estava visível.
      await vi.advanceTimersByTimeAsync(800)
      await wrapper.find('.home-page__carousel-cover--active').trigger('click')
      expect(overlay().classes()).not.toContain('home-page__carousel-overlay--peek')
      expect(overlay().classes()).toContain('home-page__carousel-overlay--closed')
    } finally {
      vi.useRealTimers()
    }
  })

  it('mantém o CTA fora da área rolável da ficha', async () => {
    const wrapper = await selectView('Carrossel')

    const scroll = wrapper.find('.home-page__carousel-overlay-scroll')
    expect(scroll.exists()).toBe(true)
    expect(scroll.find('.home-page__carousel-info').exists()).toBe(true)
    expect(scroll.find('.home-page__carousel-cta').exists()).toBe(false)
    expect(
      wrapper.find('.home-page__carousel-overlay > .home-page__carousel-cta').exists(),
    ).toBe(true)
  })

  it('guarda a visualização escolhida e a restaura ao voltar', async () => {
    const wrapper = await selectView('Lista')
    expect(window.localStorage.getItem(VIEW_STORAGE_KEY)).toBe('lista')

    const remounted = await mountSuspended(LivrosPage)
    expect(remounted.find('.home-page__list-item').exists()).toBe(true)
    expect(wrapper.find('.home-page__list-item').exists()).toBe(true)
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

describe('página de livro (conteúdos extras)', () => {
  beforeEach(() => {
    relatedPosts = []
    clearNuxtData()
  })

  it('não mostra a seção quando o livro não tem extras', async () => {
    const wrapper = await mountSuspended(BookPage, { route: '/livros/la-calamita' })

    expect(wrapper.find('.book-page__extras').exists()).toBe(false)
  })

  it('lista os extras do livro', async () => {
    const wrapper = await mountSuspended(BookPage, { route: '/livros/trick-me' })

    await vi.waitFor(() => {
      expect(wrapper.findAll('.book-page__extra')).toHaveLength(2)
    })
    expect(wrapper.find('.book-page__extras-title').text()).toBe('Conteúdos extras')
  })

  it('leva o extra do tipo post para o blog já filtrado pelo livro', async () => {
    const wrapper = await mountSuspended(BookPage, { route: '/livros/trick-me' })

    await vi.waitFor(() => {
      expect(wrapper.find('.book-page__extra').exists()).toBe(true)
    })
    const post = wrapper.findAll('.book-page__extra')[0]!
    expect(post.element.tagName).toBe('A')
    expect(post.attributes('href')).toBe(
      '/blog?tipo=conteudo-extra-de-livro&filtro-livro=trick-me#post-extra-do-trick-me',
    )
    expect(post.find('.book-page__extra-kind').text()).toBe('Post do blog')
    expect(post.find('.book-page__extra-title').text()).toBe('Capítulo bônus')
  })

  it('abre o extra do tipo link em nova aba', async () => {
    const wrapper = await mountSuspended(BookPage, { route: '/livros/trick-me' })

    await vi.waitFor(() => {
      expect(wrapper.findAll('.book-page__extra')).toHaveLength(2)
    })
    const link = wrapper.findAll('.book-page__extra')[1]!
    expect(link.attributes('href')).toBe('https://example.com/playlist')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
    expect(link.find('.book-page__extra-kind').text()).toBe('Link externo')
  })

  it('considera conteúdo extra os posts associados ao livro', async () => {
    relatedPosts = [
      {
        slug: 'zen-do-python',
        title: 'Zen do Python',
        description: 'Um post ligado ao livro.',
      },
    ]

    const wrapper = await mountSuspended(BookPage, { route: '/livros/la-calamita' })

    await vi.waitFor(() => {
      expect(wrapper.findAll('.book-page__extra')).toHaveLength(1)
    })
    const post = wrapper.find('.book-page__extra')
    expect(post.attributes('href')).toBe(
      '/blog?tipo=conteudo-extra-de-livro&filtro-livro=la-calamita#post-zen-do-python',
    )
    expect(post.find('.book-page__extra-title').text()).toBe('Zen do Python')
  })

  it('não duplica o post quando ele também está configurado como extra', async () => {
    relatedPosts = [{ slug: 'extra-do-trick-me', title: 'Capítulo bônus', description: '' }]

    const wrapper = await mountSuspended(BookPage, { route: '/livros/trick-me' })

    await vi.waitFor(() => {
      expect(wrapper.findAll('.book-page__extra')).toHaveLength(2)
    })
    expect(wrapper.findAll('.book-page__extra-kind').map(node => node.text())).toEqual([
      'Post do blog',
      'Link externo',
    ])
  })
})
