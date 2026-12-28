import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { enableAutoUnmount } from '@vue/test-utils'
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
  images: [],
  badge: 'Single Destaque',
  type: 'post',
  bookSlug: null,
  imagePosition: 'below',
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
    // A biografia saiu do cabeçalho (agora vive em /sobre); os links vêm depois.
    expect(indexOf('home-page__subtitle')).toBeLessThan(indexOf('home-page__navigation'))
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

  it('leva o título do post para a página de detalhe', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const title = wrapper.findAll('.feed__post')[0]!.find('.feed__title a')
    expect(title.exists()).toBe(true)
    expect(title.attributes('href')).toBe('/blog/zen-do-python')
    expect(title.text()).toBe('Zen do Python')
  })

  it('mostra o post inteiro sem "Continuar lendo" quando o texto é curto', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const post = wrapper.findAll('.feed__post')[0]!
    expect(post.find('.feed__content').findAll('p')).toHaveLength(2)
    expect(post.find('.feed__more').exists()).toBe(false)
  })

  it('corta o texto e oferece "Continuar lendo" quando o post é longo', async () => {
    const longParagraph = `Parágrafo longo. ${'palavra '.repeat(150)}`
    feedPosts = [{ ...zenPost, content: Array.from({ length: 12 }, () => longParagraph).join('\n\n') }]
    clearNuxtData('blog-posts')

    const wrapper = await mountSuspended(BlogIndexPage)

    const post = wrapper.findAll('.feed__post')[0]!
    const more = post.find('.feed__more')
    expect(more.exists()).toBe(true)
    expect(more.text()).toBe('Continuar lendo')
    expect(more.attributes('href')).toBe('/blog/zen-do-python')
    expect(post.find('.feed__content').text().length)
      .toBeLessThan(feedPosts[0]!.content.length)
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

  it('mantém os níveis de título Markdown no conteúdo do feed', async () => {
    feedPosts = [{
      ...zenPost,
      content: 'Introdução.\n\n# Nível 1\n\n## Nível 2\n\n### Nível 3\n\n#### Nível 4\n\n##### Nível 5\n\n###### Nível 6',
    }]
    clearNuxtData('blog-posts')

    const wrapper = await mountSuspended(BlogIndexPage)
    const content = wrapper.find('.feed__content')

    expect(content.classes()).toContain('markdown-content')
    expect(content.findAll('h1, h2, h3, h4, h5, h6').map(heading => heading.element.tagName))
      .toEqual(['H1', 'H2', 'H3', 'H4', 'H5', 'H6'])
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

  it('leva para /sobre ao clicar no avatar do cabeçalho', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const avatar = wrapper.find('.site-identity .home-page__portrait-wrap')
    expect(avatar.exists()).toBe(true)
    expect(avatar.element.tagName).toBe('A')
    expect(avatar.attributes('href')).toBe('/sobre')
  })

  it('leva para /sobre ao clicar na assinatura do post', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const signature = wrapper.findAll('.feed__post')[0]!.find('.feed__signature')
    expect(signature.element.tagName).toBe('A')
    expect(signature.attributes('href')).toBe('/sobre')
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

  it('oculta o aviso de pré-venda sem esconder o livro do carrossel', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    const activeCover = wrapper.find('.book-carousel__slide--active .book-carousel__cover')
    expect(activeCover.attributes('href')).toBe('/livros/eu-fui-uma-boa-garota')
    expect(activeCover.attributes('aria-label')).toBe('Conheça Eu Fui uma Boa Garota?')
    expect(wrapper.find('.book-carousel__kicker').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Pré-venda')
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

describe('página Blog (compositor em modal)', () => {
  // O conteúdo do UModal é teleportado para o body; sem desmontar o wrapper o
  // modal de um teste vaza aberto para os seguintes.
  enableAutoUnmount(afterEach)

  beforeEach(() => {
    session.loggedIn.value = true
    session.user.value = { name: 'Dasha', role: 'admin' }
    feedPosts = [zenPost]
    clearNuxtData('blog-posts')
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith('dasha-cave:blog-post-draft:v1:')) window.localStorage.removeItem(key)
    }
  })

  // UModal mantém o conteúdo montado (v-show) ao fechar, então "visível"
  // significa data-state="open" no DialogContent.
  function composer() {
    return document.querySelector('.composer')
  }

  function composerVisible() {
    return composer()?.closest('[data-slot="content"]')?.getAttribute('data-state') === 'open'
  }

  function composerButton(label: string) {
    return [...(composer()?.querySelectorAll('.composer__actions button') ?? [])]
      .find(button => button.textContent?.includes(label))
  }

  function titleInput() {
    return composer()?.querySelector('input') as HTMLInputElement | null
  }

  function modalTitle() {
    return composer()?.closest('[data-slot="content"]')
      ?.querySelector('[data-slot="title"]')?.textContent?.trim()
  }

  it('mostra o botão de novo post para administradores', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    expect(wrapper.find('.blog-posts__toolbar button').text()).toContain('Novo post')
  })

  it('esconde o compositor de visitantes anônimos', async () => {
    session.loggedIn.value = false
    session.user.value = null

    const wrapper = await mountSuspended(BlogIndexPage)

    expect(wrapper.find('.blog-posts__toolbar').exists()).toBe(false)
  })

  it('esconde o compositor de quem está logado sem papel de admin', async () => {
    session.loggedIn.value = true
    session.user.value = { name: 'Visitante', role: 'commenter' }

    const wrapper = await mountSuspended(BlogIndexPage)

    expect(wrapper.find('.blog-posts__toolbar').exists()).toBe(false)
  })

  it('descarta o rascunho de edição ao clicar em Cancelar', async () => {
    const wrapper = await mountSuspended(BlogIndexPage, { route: '/blog?editar=zen-do-python' })

    await vi.waitFor(() => {
      expect(composerVisible()).toBe(true)
    })
    expect(titleInput()?.value).toBe('Zen do Python')
    expect(modalTitle()).toBe('Editar post')

    composerButton('Cancelar')!.click()
    await vi.waitFor(() => {
      expect(composerVisible()).toBe(false)
    })

    // Reabrir como novo post não pode trazer o conteúdo do post editado.
    await wrapper.find('.blog-posts__toolbar button').trigger('click')
    await vi.waitFor(() => {
      expect(composerVisible()).toBe(true)
    })
    expect(titleInput()?.value).toBe('')
    expect(modalTitle()).toBe('Novo post')
  })

  it('mostra o botão para descartar um rascunho de edição recuperado', async () => {
    const draftKey = 'dasha-cave:blog-post-draft:v1:post:zen-do-python'
    window.localStorage.setItem(draftKey, JSON.stringify({
      version: 1,
      draft: {
        title: 'Título recuperado',
        description: 'Descrição recuperada',
        content: 'Conteúdo recuperado',
        badge: '',
        type: 'post',
        bookSlug: '',
        imagePosition: 'below',
        images: [],
      },
    }))

    await mountSuspended(BlogIndexPage, { route: '/blog?editar=zen-do-python' })
    await vi.waitFor(() => {
      expect(composerVisible()).toBe(true)
      expect(titleInput()?.value).toBe('Título recuperado')
      expect(composerButton('Descartar edições')).toBeTruthy()
    })

    const actions = composer()?.querySelector('.composer__actions')
    const primaryActions = actions?.querySelector('.composer__actions-primary')
    expect(actions?.firstElementChild?.textContent).toContain('Descartar edições')
    expect(primaryActions?.textContent).toContain('Salvar alterações')
    expect(primaryActions?.textContent).toContain('Cancelar')

    composerButton('Descartar edições')!.click()
    await vi.waitFor(() => {
      expect(composerVisible()).toBe(true)
      expect(titleInput()?.value).toBe('Zen do Python')
      expect(composerButton('Descartar edições')).toBeUndefined()
    })
    expect(composer()?.querySelector('.tiptap')?.textContent).toContain('Primeiro parágrafo do post.')
    expect(window.localStorage.getItem(draftKey)).toBeNull()
  })

  it('permite reabrir o rascunho de edição depois de fechar o modal', async () => {
    const wrapper = await mountSuspended(BlogIndexPage, { route: '/blog?editar=zen-do-python' })

    await vi.waitFor(() => {
      expect(composerVisible()).toBe(true)
    })

    const title = titleInput()
    if (!title) throw new Error('O campo de título não foi exibido.')
    title.value = 'Título alterado no rascunho'
    title.dispatchEvent(new Event('input', { bubbles: true }))
    await vi.waitFor(() => {
      const stored = JSON.parse(window.localStorage.getItem(
        'dasha-cave:blog-post-draft:v1:post:zen-do-python',
      ) ?? 'null') as { draft?: { title?: string } } | null
      expect(stored?.draft?.title).toBe('Título alterado no rascunho')
    })

    const closeButton = composer()?.closest('[data-slot="content"]')
      ?.querySelector<HTMLButtonElement>('[data-slot="close"]')
    if (!closeButton) throw new Error('O botão para fechar o diálogo não foi exibido.')
    closeButton.click()
    await vi.waitFor(() => {
      expect(composerVisible()).toBe(false)
    })

    await wrapper.find('.post-menu__trigger').trigger('click')

    const editItem = await vi.waitFor(() => {
      const item = [...document.querySelectorAll('[role="menuitem"]')]
        .find(element => element.textContent?.includes('Editar post'))
      expect(item).toBeTruthy()
      return item!
    })
    expect(editItem.getAttribute('aria-disabled')).toBeNull()
    editItem.click()

    await vi.waitFor(() => {
      expect(composerVisible()).toBe(true)
      expect(titleInput()?.value).toBe('Título alterado no rascunho')
    })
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
    window.localStorage.removeItem('dasha-cave:blog-post-draft:v1:new')
    // useAsyncData('blog-posts') reaproveita o payload entre montagens.
    clearNuxtData('blog-posts')
  })

  afterEach(() => {
    window.localStorage.removeItem('dasha-cave:blog-post-draft:v1:new')
  })

  // O compositor vive num modal teleportado para o body: abrir + expandir
  // "Mais opções" é pré-requisito para os controles de imagem existirem.
  async function openComposer() {
    const wrapper = await mountSuspended(BlogIndexPage)

    await wrapper.find('.blog-posts__toolbar button').trigger('click')
    await vi.waitFor(() => {
      expect(document.querySelector('.composer')).not.toBeNull()
    })

    const advanced = [...document.querySelectorAll('button')]
      .find(button => button.textContent?.includes('Mais opções'))
    advanced!.click()
    await vi.waitFor(() => {
      expect(document.querySelector('.composer__image')).not.toBeNull()
    })

    return wrapper
  }

  it('mostra os controles de imagem do post no compositor', async () => {
    registerEndpoint('/api/posts/images', () => postImages)

    await openComposer()

    const fileInput = document.querySelector<HTMLInputElement>(
      '.composer__image-upload input[type="file"]',
    )
    expect(fileInput).not.toBeNull()
    const openPicker = vi.spyOn(fileInput!, 'click').mockImplementation(() => {})
    const addImageButton = [...document.querySelectorAll('button')]
      .find(button => button.textContent?.trim() === 'Adicionar imagem')
    if (!addImageButton) throw new Error('O botão para escolher uma imagem não foi exibido.')
    addImageButton.click()
    expect(openPicker).toHaveBeenCalledOnce()
    openPicker.mockRestore()
    expect([...document.querySelectorAll('button')]
      .some(button => button.textContent?.includes('bucket'))).toBe(true)
  })

  it('mantém o modal do compositor preparado para edição em telas estreitas', async () => {
    await openComposer()

    const modal = document.querySelector('[data-slot="content"].composer-modal')
    expect(modal).not.toBeNull()
    expect(modal?.querySelector('[data-slot="body"].composer-modal__body')).not.toBeNull()
  })

  it('adiciona a imagem informada por URL ao rascunho do post', async () => {
    await openComposer()

    const imageUrl = 'https://example.com/capa.jpg'
    const urlInput = document.querySelector<HTMLInputElement>('.composer__image-add input')
    if (!urlInput) throw new Error('O campo de URL da imagem não foi exibido.')

    urlInput.value = imageUrl
    urlInput.dispatchEvent(new Event('input', { bubbles: true }))
    const addButton = [...document.querySelectorAll('button')]
      .find(button => button.textContent?.trim() === 'Adicionar URL')
    if (!addButton) throw new Error('O botão para adicionar imagem não foi exibido.')
    expect(addButton.type).toBe('button')
    addButton.click()

    await vi.waitFor(() => {
      const previews = [...document.querySelectorAll<HTMLImageElement>('.composer__image-preview img')]
      expect(previews.some(image => image.getAttribute('src') === imageUrl)).toBe(true)
    })
    const stored = JSON.parse(
      window.localStorage.getItem('dasha-cave:blog-post-draft:v1:new') ?? 'null',
    ) as { draft?: { images?: string[] } } | null
    expect(stored?.draft?.images).toContain(imageUrl)
  })

  it('adiciona ao rascunho a imagem retornada pelo upload', async () => {
    const imageUrl = '/api/posts/images/uploaded.jpg'
    registerEndpoint('/api/posts/image', () => ({ image: imageUrl }), { method: 'POST' })
    await openComposer()

    const fileInput = document.querySelector<HTMLInputElement>(
      '.composer__image-upload input[type="file"]',
    )
    if (!fileInput) throw new Error('O campo de upload de imagem não foi exibido.')
    Object.defineProperty(fileInput, 'files', {
      configurable: true,
      value: [new File(['image'], 'capa.jpg', { type: 'image/jpeg' })],
    })
    fileInput.dispatchEvent(new Event('change', { bubbles: true }))

    await vi.waitFor(() => {
      const previews = [...document.querySelectorAll<HTMLImageElement>('.composer__image-preview img')]
      expect(previews.some(image => image.getAttribute('src') === imageUrl)).toBe(true)
    })
    const stored = JSON.parse(
      window.localStorage.getItem('dasha-cave:blog-post-draft:v1:new') ?? 'null',
    ) as { draft?: { images?: string[] } } | null
    expect(stored?.draft?.images).toContain(imageUrl)
  })

  it('adiciona ao rascunho uma imagem escolhida no bucket', async () => {
    registerEndpoint('/api/posts/images', () => postImages)
    await openComposer()

    const bucketButton = [...document.querySelectorAll('button')]
      .find(button => button.textContent?.includes('Escolher imagem do bucket'))
    if (!bucketButton) throw new Error('O botão para escolher imagens do bucket não foi exibido.')
    bucketButton.click()

    const imageButton = await vi.waitFor(() => {
      const button = document.querySelector<HTMLButtonElement>(
        '.composer__image-option[aria-label^="Selecionar"]',
      )
      expect(button).not.toBeNull()
      return button!
    })
    imageButton.click()

    await vi.waitFor(() => {
      const previews = [...document.querySelectorAll<HTMLImageElement>('.composer__image-preview img')]
      expect(previews.some(image => image.getAttribute('src') === postImages[0]!.url)).toBe(true)
    })
    const stored = JSON.parse(
      window.localStorage.getItem('dasha-cave:blog-post-draft:v1:new') ?? 'null',
    ) as { draft?: { images?: string[] } } | null
    expect(stored?.draft?.images).toContain(postImages[0]!.url)
  })

  it('continua exibindo a imagem já salva no post publicado', async () => {
    feedPosts = [{ ...zenPost, image: postImages[0]!.url }]

    try {
      const wrapper = await mountSuspended(BlogIndexPage)

      await vi.waitFor(() => {
        expect(wrapper.find('.feed__image').exists()).toBe(true)
      })
      // Imagens vindas da API não passam pelo IPX (que só enxerga public/),
      // então o src precisa ser servido direto.
      expect(wrapper.find('.feed__image').attributes('src')).toBe(postImages[0]!.url)
    }
    finally {
      feedPosts = [zenPost]
    }
  })

  // O feed precisa de uma versão reduzida: imagem quadrada em tamanho cheio
  // empurraria o texto para fora da tela.
  it('mostra a imagem do feed em formato quadrado e reduzido', async () => {
    feedPosts = [{ ...zenPost, image: postImages[0]!.url }]

    try {
      const wrapper = await mountSuspended(BlogIndexPage)

      await vi.waitFor(() => {
        expect(wrapper.find('.feed__image').exists()).toBe(true)
      })
      expect(wrapper.find('.feed__image').classes()).toContain('post-image--square')
      expect(wrapper.find('.feed__image').classes()).toContain('post-image--small')
    }
    finally {
      feedPosts = [zenPost]
    }
  })

  it('renderiza a imagem acima do texto quando o post pede', async () => {
    feedPosts = [{ ...zenPost, image: postImages[0]!.url, imagePosition: 'above' }]

    try {
      const wrapper = await mountSuspended(BlogIndexPage)

      await vi.waitFor(() => {
        expect(wrapper.find('.feed__image').exists()).toBe(true)
      })
      const body = wrapper.find('.feed__body')
      const first = body.element.firstElementChild as HTMLElement
      expect(first.className).toContain('post-image-frame')
      expect(first.querySelector('img')?.className).toContain('feed__image')
    }
    finally {
      feedPosts = [zenPost]
    }
  })

  it('oferece a escolha de posição da imagem no compositor', async () => {
    await openComposer()

    const triggers = [...document.querySelectorAll('button')]
      .filter(button => ['Acima do texto', 'Abaixo do texto']
        .some(label => button.textContent?.includes(label)))

    expect(triggers.length).toBeGreaterThan(0)
    expect(triggers.some(button => button.textContent?.includes('Abaixo do texto'))).toBe(true)
  })

  it('salva o valor textual ao selecionar um tipo sugerido', async () => {
    window.localStorage.clear()
    await openComposer()

    const typeInput = document.querySelector<HTMLInputElement>(
      '.composer__meta input[placeholder^="post,"]',
    )
    if (!typeInput) throw new Error('O campo de tipo do post não foi exibido.')
    typeInput.focus()
    typeInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))

    const option = await vi.waitFor(() => {
      const item = [...document.querySelectorAll<HTMLElement>('[data-slot="item"]')]
        .find(element => element.textContent?.includes('Conteúdo extra de livro'))
      expect(item).toBeTruthy()
      return item!
    })
    option.click()

    await vi.waitFor(() => {
      const stored = JSON.parse(window.localStorage.getItem('dasha-cave:blog-post-draft:v1:new') ?? 'null') as {
        draft?: { type?: unknown }
      } | null
      expect(stored?.draft?.type).toBe('conteudo-extra-de-livro')
    })
    expect(typeInput.value).not.toBe('[object Object]')
  })
})

describe('página Blog (carrossel de imagens)', () => {
  const gallery = [
    '/api/posts/images/11111111-1111-1111-1111-111111111111.jpg',
    '/api/posts/images/22222222-2222-2222-2222-222222222222.jpg',
    '/api/posts/images/33333333-3333-3333-3333-333333333333.jpg',
  ]

  beforeEach(() => {
    session.loggedIn.value = false
    session.user.value = null
    feedPosts = [zenPost]
    clearNuxtData('blog-posts')
    clearNuxtData('blog-posts-all')
  })

  afterEach(() => {
    feedPosts = [zenPost]
  })

  it('mostra um carrossel com um pontinho por imagem', async () => {
    feedPosts = [{ ...zenPost, images: gallery }]

    const wrapper = await mountSuspended(BlogIndexPage)

    await vi.waitFor(() => {
      expect(wrapper.find('.post-carousel').exists()).toBe(true)
    })
    const dots = wrapper.findAll('.post-carousel__dot')
    expect(dots).toHaveLength(3)
    expect(dots[0]!.classes()).toContain('post-carousel__dot--active')
    expect(dots[0]!.attributes('aria-label')).toBe('Ir para imagem 1')
    // Com carrossel a imagem não é repetida solta abaixo do texto.
    expect(wrapper.find('.feed__image').exists()).toBe(false)
    // Imagens da API são servidas direto: o IPX só enxerga public/.
    expect(wrapper.findAll('.post-carousel__image').map(image => image.attributes('src')))
      .toEqual(gallery)
    // No feed o carrossel também fica reduzido.
    expect(wrapper.find('.post-carousel').classes()).toContain('post-carousel--small')
  })

  it('troca de imagem ao clicar em um pontinho', async () => {
    feedPosts = [{ ...zenPost, images: gallery }]

    const wrapper = await mountSuspended(BlogIndexPage)
    await vi.waitFor(() => {
      expect(wrapper.findAll('.post-carousel__dot')).toHaveLength(3)
    })

    await wrapper.findAll('.post-carousel__dot')[2]!.trigger('click')

    expect(wrapper.find('.post-carousel__track').attributes('style'))
      .toContain('translateX(-200%)')
    expect(wrapper.findAll('.post-carousel__dot')[2]!.classes())
      .toContain('post-carousel__dot--active')
  })

  it('coloca as setas ao lado dos pontinhos', async () => {
    feedPosts = [{ ...zenPost, images: gallery }]

    const wrapper = await mountSuspended(BlogIndexPage)
    await vi.waitFor(() => {
      expect(wrapper.findAll('.post-carousel__image')).toHaveLength(3)
    })

    const dotsRow = wrapper.find('.post-carousel__dots')
    expect(dotsRow.findAll('.post-carousel__arrow')).toHaveLength(2)
    expect(dotsRow.findAll('.post-carousel__dot')).toHaveLength(3)
  })

  it('navega pelas imagens com as setas laterais', async () => {
    feedPosts = [{ ...zenPost, images: gallery }]

    const wrapper = await mountSuspended(BlogIndexPage)
    await vi.waitFor(() => {
      expect(wrapper.findAll('.post-carousel__image')).toHaveLength(3)
    })

    await wrapper.find('.post-carousel__arrow--next').trigger('click')
    expect(wrapper.find('.post-carousel__track').attributes('style'))
      .toContain('translateX(-100%)')

    await wrapper.find('.post-carousel__arrow--prev').trigger('click')
    expect(wrapper.find('.post-carousel__track').attributes('style'))
      .toContain('translateX(-0%)')
  })

  it('navega ao clicar nas bordas da imagem', async () => {
    feedPosts = [{ ...zenPost, images: gallery }]

    const wrapper = await mountSuspended(BlogIndexPage)
    await vi.waitFor(() => {
      expect(wrapper.findAll('.post-carousel__image')).toHaveLength(3)
    })

    await wrapper.find('.post-carousel__edge--next').trigger('click')
    expect(wrapper.find('.post-carousel__track').attributes('style'))
      .toContain('translateX(-100%)')

    await wrapper.find('.post-carousel__edge--prev').trigger('click')
    expect(wrapper.find('.post-carousel__track').attributes('style'))
      .toContain('translateX(-0%)')
  })

  it('preenche as sobras com uma cópia desfocada da imagem', async () => {
    feedPosts = [{ ...zenPost, images: gallery }]

    const wrapper = await mountSuspended(BlogIndexPage)
    await vi.waitFor(() => {
      expect(wrapper.findAll('.post-carousel__image')).toHaveLength(3)
    })

    // A imagem não é recortada: quem não é quadrada ganha fundo turvo.
    const blur = wrapper.findAll('.post-carousel__blur')
    expect(blur).toHaveLength(3)
    expect(blur[0]!.attributes('style')).toContain(gallery[0]!)
  })

  it('esconde as setas quando há uma única imagem', async () => {
    feedPosts = [{ ...zenPost, images: [gallery[0]!] }]

    const wrapper = await mountSuspended(BlogIndexPage)
    await vi.waitFor(() => {
      expect(wrapper.find('.feed__image').exists()).toBe(true)
    })

    expect(wrapper.find('.post-carousel__arrow').exists()).toBe(false)
  })

  it('mantém a imagem única quando o post tem só uma imagem', async () => {
    feedPosts = [{ ...zenPost, images: [gallery[0]!] }]

    const wrapper = await mountSuspended(BlogIndexPage)

    await vi.waitFor(() => {
      expect(wrapper.find('.feed__image').exists()).toBe(true)
    })
    expect(wrapper.find('.post-carousel').exists()).toBe(false)
  })
})

describe('página Blog (filtros do topo)', () => {
  const extraPost = {
    ...zenPost,
    id: 3,
    slug: 'extra-do-trick-me',
    title: 'Extra do Trick Me',
    description: 'Capítulo bônus.',
    content: 'Um capítulo extra do livro Trick Me.',
    badge: '',
    type: 'conteudo-extra-de-livro',
    bookSlug: 'trick-me',
  }

  const chipLabels = (wrapper: Awaited<ReturnType<typeof mountSuspended>>) =>
    wrapper.findAll('.blog-filters__chip').map(chip => chip.text())

  beforeEach(() => {
    session.loggedIn.value = false
    session.user.value = null
    feedPosts = [zenPost, extraPost]
    clearNuxtData('blog-posts')
    clearNuxtData('blog-posts-all')
  })

  afterEach(async () => {
    feedPosts = [zenPost]
    await useRouter().replace('/blog')
  })

  it('lista um chip por tipo de post, com "Todos" ativo por padrão', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    await vi.waitFor(() => {
      expect(chipLabels(wrapper)).toEqual(['Todos', 'Post', 'Conteúdo extra de livro'])
    })
    const chips = wrapper.findAll('.blog-filters__chip')
    expect(chips[0]!.attributes('aria-pressed')).toBe('true')
    expect(chips[0]!.classes()).toContain('blog-filters__chip--active')
  })

  it('filtra por tipo gravando ?tipo= na URL', async () => {
    const router = useRouter()
    const wrapper = await mountSuspended(BlogIndexPage)

    await vi.waitFor(() => {
      expect(wrapper.findAll('.blog-filters__chip')).toHaveLength(3)
    })
    await wrapper.findAll('.blog-filters__chip')[2]!.trigger('click')

    await vi.waitFor(() => {
      expect(router.currentRoute.value.query.tipo).toBe('conteudo-extra-de-livro')
    })
    expect(wrapper.findAll('.blog-filters__chip')[2]!.classes())
      .toContain('blog-filters__chip--active')
  })

  it('mostra o seletor de livro sempre, com todos os livros disponíveis', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    await vi.waitFor(() => {
      expect(wrapper.find('.blog-filters__book').exists()).toBe(true)
    })
    const options = wrapper.findAll('.blog-filters__book option').map(option => option.text())
    expect(options).toEqual(['Todos os livros', ...booksFixture.map(book => book.title)])
  })

  it('grava ?filtro-livro= ao escolher um livro', async () => {
    const router = useRouter()
    const wrapper = await mountSuspended(BlogIndexPage)

    await vi.waitFor(() => {
      expect(wrapper.find('.blog-filters__book').exists()).toBe(true)
    })
    await wrapper.find('.blog-filters__book select').setValue('trick-me')

    await vi.waitFor(() => {
      expect(router.currentRoute.value.query['filtro-livro']).toBe('trick-me')
    })
  })

  it('filtra por livro sem exigir o tipo conteúdo extra', async () => {
    const wrapper = await mountSuspended(BlogIndexPage, {
      route: '/blog?filtro-livro=trick-me',
    })

    await vi.waitFor(() => {
      expect(wrapper.find('.blog-filters__book').exists()).toBe(true)
    })
    expect((wrapper.find('.blog-filters__book select').element as HTMLSelectElement).value)
      .toBe('trick-me')
  })

  it('abre já filtrado quando a URL traz tipo e livro', async () => {
    const wrapper = await mountSuspended(BlogIndexPage, {
      route: '/blog?tipo=conteudo-extra-de-livro&filtro-livro=trick-me',
    })

    await vi.waitFor(() => {
      expect(wrapper.findAll('.blog-filters__chip')[2]!.classes())
        .toContain('blog-filters__chip--active')
    })
    expect((wrapper.find('.blog-filters__book select').element as HTMLSelectElement).value)
      .toBe('trick-me')
  })

  it('só mostra as setas quando os tipos transbordam a linha', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    await vi.waitFor(() => {
      expect(wrapper.findAll('.blog-filters__chip')).toHaveLength(3)
    })
    // Sem overflow (jsdom mede zero) as setas ficam escondidas.
    expect(wrapper.find('.blog-filters__arrow').exists()).toBe(false)
  })

  it('rola a faixa de tipos e desativa a seta no fim de cada lado', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    await vi.waitFor(() => {
      expect(wrapper.findAll('.blog-filters__chip')).toHaveLength(3)
    })

    const track = wrapper.find('.blog-filters__track').element as HTMLElement
    const scrollBy = vi.fn()
    track.scrollBy = scrollBy
    Object.defineProperty(track, 'clientWidth', { value: 300, configurable: true })
    Object.defineProperty(track, 'scrollWidth', { value: 900, configurable: true })
    Object.defineProperty(track, 'scrollLeft', { value: 0, writable: true, configurable: true })
    await wrapper.find('.blog-filters__track').trigger('scroll')

    const prev = () => wrapper.find('.blog-filters__arrow--prev')
    const next = () => wrapper.find('.blog-filters__arrow--next')

    expect(prev().attributes('disabled')).toBeDefined()
    expect(next().attributes('disabled')).toBeUndefined()

    await next().trigger('click')
    expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' }))
    expect(scrollBy.mock.calls[0]![0].left).toBeGreaterThan(0)

    // No meio da faixa as duas setas ficam ativas.
    track.scrollLeft = 300
    await wrapper.find('.blog-filters__track').trigger('scroll')
    expect(prev().attributes('disabled')).toBeUndefined()
    expect(next().attributes('disabled')).toBeUndefined()

    // Chegando ao fim, só a seta da esquerda continua ativa.
    track.scrollLeft = 600
    await wrapper.find('.blog-filters__track').trigger('scroll')
    expect(prev().attributes('disabled')).toBeUndefined()
    expect(next().attributes('disabled')).toBeDefined()

    await prev().trigger('click')
    expect(scrollBy.mock.calls[1]![0].left).toBeLessThan(0)
  })

  it('dá um id de âncora para cada post do feed', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    await vi.waitFor(() => {
      expect(wrapper.findAll('.feed__post')).toHaveLength(2)
    })
    expect(wrapper.findAll('.feed__post').map(post => post.attributes('id')))
      .toEqual(['post-zen-do-python', 'post-extra-do-trick-me'])
  })

  it('marca o conteúdo extra com o tipo e o livro de origem', async () => {
    const wrapper = await mountSuspended(BlogIndexPage)

    await vi.waitFor(() => {
      expect(wrapper.findAll('.feed__type')).toHaveLength(1)
    })
    expect(wrapper.find('.feed__type').text()).toBe('Conteúdo extra de livro · Trick Me')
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
