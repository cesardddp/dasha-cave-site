import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { ref } from 'vue'

import BlogIndexPage from '~/pages/blog/index.vue'
import { booksFixture } from './fixtures/books'

// O compositor inline só aparece para admin. useUserSession não existe fora
// de um servidor real, então substituímos o composable e controlamos a sessão.
const session = {
  loggedIn: ref(false),
  user: ref<{ name: string, role?: string } | null>(null),
  fetch: vi.fn(),
}


mockNuxtImport('useUserSession', () => () => session)

// Seam 3 (componente): página de listagem do blog. Blackbox.
// O ambiente 'nuxt' roda no browser (happy-dom) sem backend real, então
// mockamos a REDE com registerEndpoint — o componente continua recebendo
// dados pelo useFetch de verdade; apenas a resposta HTTP é controlada.
// Seam 3 (componente): página de listagem do blog. Blackbox.
// O ambiente 'nuxt' roda no browser (happy-dom) sem backend real, então
// mockamos a REDE com registerEndpoint — o componente continua consumindo
// via useBlogPosts → GraphQL; apenas a resposta HTTP de /api/graphql é
// controlada para o teste ser determinístico.
const zenPost = {
  id: 1,
  slug: 'zen-do-python',
  title: 'Zen do Python',
  description: 'Aforismos de Tim Peters.',
  content: 'Primeiro parágrafo do post.\n\nSegundo parágrafo com **destaque**.',
  image: null,
  badge: 'Single Destaque',
  publishedAt: '2025-11-14T21:00:00.000Z',
  author: { name: 'Dasha', avatar: null },
}

const postWithoutDescription = {
  ...zenPost,
  id: 2,
  slug: 'post-sem-descricao',
  title: 'Post sem descrição',
  description: '',
  content: 'Apenas o conteúdo do post.',
  badge: '',
}

// A descrição é opcional, então o feed precisa saber exibir posts sem ela.
let feedPosts = [zenPost]

registerEndpoint('/api/graphql', () => ({ data: { posts: feedPosts } }))

// O carrossel de livros no topo do blog busca /api/books por conta própria.
registerEndpoint('/api/books', () => booksFixture)

describe('página Blog (listagem)', () => {
  beforeEach(() => {
    session.loggedIn.value = false
    session.user.value = null
    feedPosts = [zenPost]
    // useAsyncData('blog-posts') reaproveita o payload entre montagens.
    clearNuxtData('blog-posts')
  })

  it('usa a identidade da Dasha como cabeçalho, sem título "Blog"', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const headers = wrapper.findAll('h1')
    expect(headers).toHaveLength(1)
    expect(headers[0]!.text()).toBe('Dasha Cave')
    expect(wrapper.text()).not.toContain('Reflexões taciturnas')
  })

  it('coloca o avatar ao lado dos títulos e os links logo abaixo', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const html = wrapper.find('.site-identity').html()
    const indexOf = (selector: string) => html.indexOf(selector)

    expect(indexOf('home-page__portrait-wrap')).toBeGreaterThan(-1)
    expect(indexOf('home-page__portrait-wrap')).toBeLessThan(indexOf('home-page__title'))
    expect(indexOf('home-page__subtitle')).toBeLessThan(indexOf('home-page__bio'))
    expect(indexOf('home-page__bio')).toBeLessThan(indexOf('home-page__navigation'))
  })

  it('mantém o botão Blog rolando até a lista de posts', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const nav = wrapper.find('.home-page__navigation')
    const blogLink = nav.findAll('a').find(l => l.text().includes('Blog'))

    expect(blogLink).toBeDefined()
    expect(blogLink!.attributes('href')).toBe('#postagens')
    expect(wrapper.find('#postagens').exists()).toBe(true)
    expect(wrapper.find('#postagens').html()).toContain('feed')
  })

  it('funciona como feed único, sem links para páginas de post', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)
    const links = wrapper.findAll('a')
      .map(l => l.attributes('href'))
      .filter(h => h?.startsWith('/blog/'))
    expect(links).toEqual([])
    expect(wrapper.find('.feed__title a').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Ver página do post')
  })

  it('renderiza o feed em lista vertical com o conteúdo completo', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const posts = wrapper.findAll('.feed__post')
    expect(posts).toHaveLength(1)
    expect(posts[0]!.find('.feed__title').text()).toBe('Zen do Python')

    const content = posts[0]!.find('.feed__content')
    const paragraphs = content.findAll('p')
    expect(paragraphs[1]!.text()).toContain('Segundo parágrafo')
    expect(content.find('strong').text()).toBe('destaque')
  })

  it('separa em vários badges o texto separado por espaço', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const badges = wrapper.findAll('.feed__post')[0]!.findAll('.feed__badge')
    expect(badges.map(badge => badge.text())).toEqual(['Single', 'Destaque'])
  })

  it('deixa no topo do post apenas a data e o título', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const header = wrapper.findAll('.feed__post')[0]!.find('.feed__header')
    expect(header.find('.feed__title').text()).toBe('Zen do Python')
    expect(header.find('.feed__date').exists()).toBe(true)
    expect(header.find('.feed__heading').element.firstElementChild?.className).toBe('feed__date')
    expect(header.find('.feed__author-name').exists()).toBe(false)
    expect(header.find('.feed__badge').exists()).toBe(false)
  })

  it('assina o fim do corpo do post com o autor, alinhado à direita', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const body = wrapper.findAll('.feed__post')[0]!.find('.feed__body')
    const signature = body.find('.feed__signature')

    expect(signature.exists()).toBe(true)
    expect(signature.find('.feed__author-name').text()).toContain('Dasha')
    expect(body.element.lastElementChild).toBe(signature.element)
  })

  it('mostra os badges no rodapé, fora do corpo e do autor', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const post = wrapper.findAll('.feed__post')[0]!
    const footer = post.find('.feed__footer')

    expect(footer.findAll('.feed__badge').map(badge => badge.text())).toEqual(['Single', 'Destaque'])
    expect(post.find('.feed__body .feed__badge').exists()).toBe(false)
    expect(post.find('.feed__author-info').exists()).toBe(false)
  })

  it('esconde a descrição quando o post não tem uma', async () => {
    feedPosts = [postWithoutDescription]
    clearNuxtData('blog-posts')

    const wrapper = await mountSuspended(BlogIndexPage)

    const post = wrapper.findAll('.feed__post')[0]!
    expect(post.find('.feed__description').exists()).toBe(false)
    expect(post.find('.feed__content').text()).toContain('Apenas o conteúdo do post.')
    expect(post.find('.feed__signature').exists()).toBe(true)
  })

  it('mostra a descrição quando o post tem uma', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const description = wrapper.findAll('.feed__post')[0]!.find('.feed__description')
    expect(description.exists()).toBe(true)
    expect(description.text()).toBe('Aforismos de Tim Peters.')
  })
})

describe('página Blog (carrossel de livros)', () => {
  it('mostra o carrossel de livros no topo, antes do feed', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)
    const html = wrapper.html()

    expect(wrapper.find('.book-carousel').exists()).toBe(true)
    expect(html.indexOf('book-carousel')).toBeLessThan(html.indexOf('feed__post'))
  })

  it('renderiza todas as capas, com duas de cada lado da atual', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const slides = wrapper.findAll('.book-carousel__slide')
    expect(slides).toHaveLength(booksFixture.length)
    expect(slides.filter(slide => slide.classes('book-carousel__slide--active'))).toHaveLength(1)
    expect(slides[0]!.classes()).toContain('book-carousel__slide--active')
    expect(slides[1]!.classes()).toContain('book-carousel__slide--next')
    expect(slides[2]!.classes()).toContain('book-carousel__slide--far-next')
    expect(slides[3]!.classes()).toContain('book-carousel__slide--far-prev')
    expect(slides[booksFixture.length - 1]!.classes()).toContain('book-carousel__slide--prev')
  })

  it('dá pista de navegação também na segunda capa de cada lado', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const farNext = wrapper.find('.book-carousel__slide--far-next')
    const farPrev = wrapper.find('.book-carousel__slide--far-prev')

    expect(farNext.find('.book-carousel__cover').element.tagName).toBe('BUTTON')
    expect(farNext.find('.book-carousel__cover').attributes('aria-label')).toBe('Próximo livro')
    expect(farNext.find('.book-carousel__side-hint').text()).toBe('›')

    expect(farPrev.find('.book-carousel__cover').attributes('aria-label')).toBe('Livro anterior')
    expect(farPrev.find('.book-carousel__side-hint').text()).toBe('‹')
  })

  it('centraliza o livro da segunda capa ao clicar nela', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    await wrapper.find('.book-carousel__slide--far-next .book-carousel__cover').trigger('click')

    await vi.waitFor(() => {
      expect(wrapper.find('.book-carousel__book-title').text()).toBe('La Calamità')
    })
  })

  it('abre no primeiro livro, com capa, título e link para a página dele', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const active = wrapper.find('.book-carousel__slide--active')
    const cover = active.find('.book-carousel__cover')
    expect(cover.attributes('href')).toBe('/livros/eu-fui-uma-boa-garota')
    expect(cover.find('img').attributes('alt')).toBe('Capa de Eu Fui uma Boa Garota?')

    // Título e sinopse ficam abaixo da capa centralizada, não dentro do slide.
    expect(active.find('.book-carousel__book-title').exists()).toBe(false)
    expect(wrapper.find('.book-carousel__book-title').text()).toBe('Eu Fui uma Boa Garota?')
    expect(wrapper.find('.book-carousel__synopsis').text()).toBe('Sinopse.')
  })

  it('centraliza o livro lateral ao clicar na capa dele, sem abrir o livro', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const nextSlide = wrapper.find('.book-carousel__slide--next')
    const nextCover = nextSlide.find('.book-carousel__cover')

    // A capa lateral é um botão de navegação: não leva para a página do livro.
    expect(nextCover.element.tagName).toBe('BUTTON')
    expect(nextCover.attributes('href')).toBeUndefined()
    expect(nextCover.attributes('aria-label')).toBe('Próximo livro')
    expect(nextSlide.find('.book-carousel__side-hint').text()).toBe('›')

    await nextCover.trigger('click')

    await vi.waitFor(() => {
      expect(wrapper.find('.book-carousel__book-title').text()).toBe('Trick Me')
    })
    expect(wrapper.find('.book-carousel__slide--active .book-carousel__cover').attributes('href'))
      .toBe('/livros/trick-me')
  })

  it('não renderiza navegação inferior, só as capas', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    expect(wrapper.find('.book-carousel__controls').exists()).toBe(false)
    expect(wrapper.find('.book-carousel__arrow').exists()).toBe(false)
    expect(wrapper.find('.book-carousel__dot').exists()).toBe(false)
  })

  it('volta ao último livro quando pede o anterior no primeiro', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    await wrapper.find('.book-carousel__slide--prev .book-carousel__cover').trigger('click')

    await vi.waitFor(() => {
      expect(wrapper.find('.book-carousel__book-title').text()).toBe('O Parque dos Pecados')
    })
  })

  it('ignora o teclado: só as capas navegam', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    await wrapper.find('.book-carousel').trigger('keydown', { key: 'ArrowRight' })

    expect(wrapper.find('.book-carousel__book-title').text()).toBe('Eu Fui uma Boa Garota?')
  })

  it('navega por swipe mesmo quando o pointerup chega em outro elemento', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const pointer = { pointerId: 1, isPrimary: true, pointerType: 'touch' }

    await wrapper.find('.book-carousel__stage')
      .trigger('pointerdown', { ...pointer, clientX: 220, clientY: 200 })
    await wrapper.find('.book-carousel__slide--active .book-carousel__cover')
      .trigger('pointerup', { ...pointer, clientX: 120, clientY: 204 })

    await vi.waitFor(() => {
      expect(wrapper.find('.book-carousel__book-title').text()).toBe('Trick Me')
    })
  })
})

describe('página Blog (compositor inline)', () => {
  it('mostra o compositor para administradores', async () => {
    session.loggedIn.value = true
    session.user.value = { name: 'Dasha', role: 'admin' }

    const wrapper = await mountSuspended(BlogIndexPage)

    expect(wrapper.find('.composer').exists()).toBe(true)
    expect(wrapper.find('.composer__title').text()).toBe('Novo post')
  })

  it('esconde o compositor de visitantes anônimos', async () => {
    session.loggedIn.value = false
    session.user.value = null

    const wrapper = await mountSuspended(BlogIndexPage)

    expect(wrapper.find('.composer').exists()).toBe(false)
  })

  it('esconde o compositor de quem está logado sem papel de admin', async () => {
    session.loggedIn.value = true
    session.user.value = { name: 'Visitante', role: 'commenter' }

    const wrapper = await mountSuspended(BlogIndexPage)

    expect(wrapper.find('.composer').exists()).toBe(false)
  })
})

describe('página Blog (imagem do post)', () => {
  const postImages = [
    { filename: '11111111-1111-1111-1111-111111111111.jpg', url: '/api/posts/images/11111111-1111-1111-1111-111111111111.jpg' },
  ]

  beforeEach(() => {
    session.loggedIn.value = true
    session.user.value = { name: 'Dasha', role: 'admin' }
    feedPosts = [zenPost]
    // useAsyncData('blog-posts') reaproveita o payload entre montagens.
    clearNuxtData('blog-posts')
  })

  // O upload de imagens de post ainda não funciona, então os controles ficam
  // escondidos mesmo para admin. Quando voltarem, este teste deve mudar.
  it('esconde os controles de imagem do post no compositor', async () => {
    registerEndpoint('/api/posts/images', () => postImages)

    const wrapper = await mountSuspended(BlogIndexPage)

    expect(wrapper.find('.composer').exists()).toBe(true)
    expect(wrapper.find('.composer__image').exists()).toBe(false)
    expect(wrapper.find('.composer__image-upload input[type="file"]').exists()).toBe(false)
    expect(wrapper.findAll('button')
      .some(button => button.text().includes('bucket'))).toBe(false)
  })

  it('continua exibindo a imagem já salva no post publicado', async () => {
    feedPosts = [{ ...zenPost, image: postImages[0]!.url }]

    try {
      const wrapper = await mountSuspended(BlogIndexPage)

      await vi.waitFor(() => {
        expect(wrapper.find('.feed__image').exists()).toBe(true)
      })
      // NuxtImg reescreve o src via IPX, então só verificamos o caminho original.
      expect(wrapper.find('.feed__image').attributes('src')).toContain(postImages[0]!.url)
    }
    finally {
      feedPosts = [zenPost]
    }
  })
})

describe('página Blog (SEO)', () => {
  beforeEach(() => {
    session.loggedIn.value = false
    session.user.value = null
    feedPosts = [zenPost]
    clearNuxtData('blog-posts')
  })

  it('publica metadados únicos com canonical e Open Graph', async () => {
    await mountSuspended(BlogIndexPage)
    // useHead aplica as tags no <head> de forma assíncrona.
    await vi.waitFor(() => {
      expect(document.title).toBe('Blog | Dasha Cave')
    })

    const content = (selector: string) =>
      document.querySelector<HTMLMetaElement>(selector)?.content

    expect(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href)
      .toBe('https://dashacave.com.br/blog')
    expect(content('meta[property="og:title"]')).toBe('Blog | Dasha Cave')
    expect(content('meta[property="og:url"]')).toBe('https://dashacave.com.br/blog')
    expect(content('meta[name="twitter:card"]')).toBe('summary_large_image')
    // A og:image é gerada em runtime pelo nuxt-og-image e não existe quando o
    // módulo está desligado no ambiente de testes (ver vitest.config.ts).
  })

  it('não envia a biografia recolhida no HTML renderizado', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    expect(wrapper.html()).not.toContain('Com formação em Filosofia e Nutrição')
    expect(wrapper.find('#dasha-cave-bio-details').exists()).toBe(false)
  })
})
