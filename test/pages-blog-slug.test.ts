import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'

import PostPage from '~/pages/blog/[slug].vue'
import { booksFixture } from './fixtures/books'

// Seam 3 (componente): página de leitura de um post. Blackbox — o teste olha
// o que o usuário vê. Sem backend no ambiente 'nuxt', a rede é mockada com
// registerEndpoint e o useBlogPost/useFetch reais consomem a resposta.
const zenPost = {
  id: 1,
  slug: 'zen-do-python',
  title: 'Zen do Python',
  description: 'Aforismos de Tim Peters.',
  content: 'Primeiro parágrafo do post.\n\nSegundo parágrafo com **destaque**.',
  image: null as string | null,
  images: [] as string[],
  badge: 'Single Destaque',
  type: 'post',
  imagePosition: 'below',
  bookSlug: null as string | null,
  publishedAt: '2025-11-14T12:00:00.000Z',
  author: { name: 'Dasha', avatar: null },
}

// postBySlug devolve null para slug inexistente (ver server/graphql).
let currentPost: typeof zenPost | null = zenPost

// A página também monta a seção de comentários, que pede `comments` no mesmo
// endpoint GraphQL. Devolver a lista vazia mantém o teste focado na leitura.
let currentComments: Array<Record<string, unknown>> = []

registerEndpoint('/api/graphql', () => ({
  data: { postBySlug: currentPost, comments: currentComments },
}))
registerEndpoint('/api/books', () => booksFixture)

const route = '/blog/zen-do-python'

async function mountPost() {
  return mountSuspended(PostPage, { route })
}

describe('página de post (leitura)', () => {
  beforeEach(() => {
    currentPost = zenPost
    currentComments = []
    clearNuxtData('blog-post-zen-do-python')
    clearNuxtData('blog-comments-zen-do-python')
    clearNuxtData('blog-books')
  })

  it('mostra data, título e o conteúdo completo do post', async () => {
    const wrapper = await mountPost()

    expect(wrapper.find('.post__date').text()).toBe('14 de nov. de 2025')
    expect(wrapper.find('.post__title').text()).toBe('Zen do Python')
    expect(wrapper.find('.post__description').text()).toBe('Aforismos de Tim Peters.')

    const content = wrapper.find('.post__content')
    expect(content.findAll('p')).toHaveLength(2)
    expect(content.find('strong').text()).toBe('destaque')
  })

  it('mantém os níveis de título Markdown no conteúdo completo', async () => {
    currentPost = {
      ...zenPost,
      content: 'Introdução.\n\n# Nível 1\n\n## Nível 2\n\n### Nível 3\n\n#### Nível 4\n\n##### Nível 5\n\n###### Nível 6',
    }

    const wrapper = await mountPost()
    const content = wrapper.find('.post__content')

    expect(content.classes()).toContain('markdown-content')
    expect(content.findAll('h1, h2, h3, h4, h5, h6').map(heading => heading.element.tagName))
      .toEqual(['H1', 'H2', 'H3', 'H4', 'H5', 'H6'])
  })

  it('assina o rodapé com o autor e os badges do post', async () => {
    const wrapper = await mountPost()

    const signature = wrapper.find('.post__signature')
    expect(signature.element.tagName).toBe('A')
    expect(signature.attributes('href')).toBe('/sobre')
    expect(signature.find('.post__author-name').text()).toContain('Dasha')

    expect(wrapper.findAll('.post__badge').map(badge => badge.text()))
      .toEqual(['Single', 'Destaque'])
  })

  it('não oferece edição nem exclusão: a página é só leitura', async () => {
    const wrapper = await mountPost()

    expect(wrapper.find('.feed__menu').exists()).toBe(false)
    expect(wrapper.find('button[aria-label*="Editar"]').exists()).toBe(false)
    expect(wrapper.findAll('button')).toHaveLength(1)
    expect(wrapper.find('button').text()).toBe('← Voltar')
  })

  it('esconde a descrição quando o post não tem uma', async () => {
    currentPost = { ...zenPost, description: '' }

    const wrapper = await mountPost()

    expect(wrapper.find('.post__description').exists()).toBe(false)
    expect(wrapper.find('.post__content').text()).toContain('Primeiro parágrafo do post.')
  })

  it('usa o primeiro parágrafo como texto quando o conteúdo está vazio', async () => {
    currentPost = { ...zenPost, content: '' }

    const wrapper = await mountPost()

    expect(wrapper.find('.post__content').text()).toContain('Aforismos de Tim Peters.')
  })

  it('mostra a imagem do post quando existe', async () => {
    currentPost = { ...zenPost, image: '/api/posts/images/1.jpg' }

    const wrapper = await mountPost()

    await vi.waitFor(() => {
      expect(wrapper.find('.post__image').exists()).toBe(true)
    })
    expect(wrapper.find('.post__image').attributes('src')).toContain('/api/posts/images/1.jpg')
  })

  it('trava a imagem do post em um quadrado', async () => {
    currentPost = { ...zenPost, image: '/api/posts/images/1.jpg' }

    const wrapper = await mountPost()

    await vi.waitFor(() => {
      expect(wrapper.find('.post__image').exists()).toBe(true)
    })
    expect(wrapper.find('.post__image').classes()).toContain('post-image--square')
  })

  it('preenche as sobras da imagem única com uma cópia desfocada', async () => {
    currentPost = { ...zenPost, image: '/api/posts/images/1.jpg' }

    const wrapper = await mountPost()

    await vi.waitFor(() => {
      expect(wrapper.find('.post__image').exists()).toBe(true)
    })
    const frame = wrapper.find('.post-image-frame')
    expect(frame.exists()).toBe(true)
    expect(frame.find('.post-image-frame__blur').attributes('style'))
      .toContain('/api/posts/images/1.jpg')
  })

  it('renderiza a imagem abaixo do texto por padrão', async () => {
    currentPost = { ...zenPost, image: '/api/posts/images/1.jpg' }

    const wrapper = await mountPost()

    await vi.waitFor(() => {
      expect(wrapper.find('.post__image').exists()).toBe(true)
    })
    const content = wrapper.find('.post__content').element
    const image = wrapper.find('.post__image').element
    expect(content.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('renderiza a imagem acima do texto quando o post pede', async () => {
    currentPost = { ...zenPost, image: '/api/posts/images/1.jpg', imagePosition: 'above' }

    const wrapper = await mountPost()

    await vi.waitFor(() => {
      expect(wrapper.find('.post__image').exists()).toBe(true)
    })
    const content = wrapper.find('.post__content').element
    const image = wrapper.find('.post__image').element
    expect(image.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('mostra o tipo do post quando não é o padrão', async () => {
    currentPost = { ...zenPost, type: 'resenha' }

    const wrapper = await mountPost()

    expect(wrapper.find('.post__type').text()).toBe('Resenha')
  })

  it('esconde o tipo do post padrão', async () => {
    const wrapper = await mountPost()

    expect(wrapper.find('.post__type').exists()).toBe(false)
  })

  it('explica que o post não existe quando o slug não é encontrado', async () => {
    currentPost = null

    const wrapper = await mountPost()

    expect(wrapper.find('.post-page--missing').exists()).toBe(true)
    expect(wrapper.find('.post-page--missing h1').text()).toBe('Post não encontrado')
    expect(wrapper.find('.post-page__link').attributes('href')).toBe('/blog')
    expect(wrapper.find('.post').exists()).toBe(false)
  })
})

describe('página de post (voltar)', () => {
  beforeEach(() => {
    currentPost = zenPost
    currentComments = []
    clearNuxtData('blog-post-zen-do-python')
    clearNuxtData('blog-comments-zen-do-python')
    clearNuxtData('blog-books')
  })

  it('volta para a página anterior quando existe histórico', async () => {
    const router = useRouter()
    const wrapper = await mountPost()

    await router.push('/blog')
    await router.push(route)
    expect(router.options.history.state.back).toBe('/blog')

    const back = vi.spyOn(router, 'back').mockImplementation(() => {})
    await wrapper.find('.post-page__back').trigger('click')

    expect(back).toHaveBeenCalledTimes(1)
    back.mockRestore()
  })

  it('cai em /blog quando não há página anterior', async () => {
    const router = useRouter()
    const wrapper = await mountPost()

    const state = router.options.history.state as { back?: string | null }
    const previous = state.back
    state.back = null

    const back = vi.spyOn(router, 'back').mockImplementation(() => {})
    await wrapper.find('.post-page__back').trigger('click')

    expect(back).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/blog'))

    back.mockRestore()
    state.back = previous
  })
})

describe('página de post (comentários)', () => {
  beforeEach(() => {
    currentPost = zenPost
    currentComments = []
    clearNuxtData('blog-post-zen-do-python')
    clearNuxtData('blog-comments-zen-do-python')
    clearNuxtData('blog-books')
  })

  it('convida a entrar na conta quando o visitante não está logado', async () => {
    const wrapper = await mountPost()

    await vi.waitFor(() => {
      expect(wrapper.find('.comments').exists()).toBe(true)
    })

    expect(wrapper.find('.comments__form').exists()).toBe(false)
    expect(wrapper.find('.comments__signin-link').attributes('href')).toBe('/login')
    expect(wrapper.find('.comments__empty').text()).toContain('Nenhum comentário')
  })

  it('lista os comentários aprovados com a inicial do autor', async () => {
    currentComments = [
      {
        id: 1,
        content: 'Comentário aprovado.',
        status: 'approved',
        createdAt: '2025-11-15T10:00:00.000Z',
        updatedAt: '2025-11-15T10:00:00.000Z',
        editedAt: null,
        deleted: false,
        canEdit: false,
        canDelete: false,
        author: { id: 7, name: 'Fulana', avatar: null },
        replies: [],
      },
    ]

    const wrapper = await mountPost()

    await vi.waitFor(() => {
      expect(wrapper.findAll('.comments__item')).toHaveLength(1)
    })

    expect(wrapper.find('.comments__body').text()).toBe('Comentário aprovado.')
    expect(wrapper.find('.user-avatar__initial').text()).toBe('F')
    expect(wrapper.find('.comments__count').text()).toBe('1')
  })
})

describe('página de post (SEO)', () => {
  beforeEach(() => {
    currentPost = zenPost
    currentComments = []
    clearNuxtData('blog-post-zen-do-python')
    clearNuxtData('blog-comments-zen-do-python')
    clearNuxtData('blog-books')
  })

  it('publica metadados do post com canonical e Open Graph', async () => {
    await mountPost()

    // useHead aplica as tags no <head> de forma assíncrona.
    await vi.waitFor(() => {
      expect(document.title).toBe('Zen do Python | Dasha Cave')
    })

    const content = (selector: string) =>
      document.querySelector<HTMLMetaElement>(selector)?.content

    expect(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href)
      .toBe('https://dashacave.com.br/blog/zen-do-python')
    expect(content('meta[property="og:title"]')).toBe('Zen do Python | Dasha Cave')
    expect(content('meta[property="og:url"]')).toBe('https://dashacave.com.br/blog/zen-do-python')
    expect(content('meta[property="og:type"]')).toBe('article')
  })
})
