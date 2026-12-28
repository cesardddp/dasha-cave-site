import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { effectScope } from 'vue'
import type { GqlPostSummary } from '~/graphql/graphql-env'
import { useComposer } from '~/composables/useComposer'

const NEW_POST_DRAFT_KEY = 'dasha-cave:blog-post-draft:v1:new'
const POST_DRAFT_STORAGE_PREFIX = 'dasha-cave:blog-post-draft:v1:post:'
const scopes: ReturnType<typeof effectScope>[] = []

function createComposer() {
  const scope = effectScope()
  scopes.push(scope)
  const composer = scope.run(() => useComposer())
  if (!composer) throw new Error('Não foi possível criar o composer de teste.')
  return composer
}

function post(slug: string, title: string): GqlPostSummary {
  return {
    id: 1,
    slug,
    title,
    description: `Descrição de ${title}`,
    content: `Conteúdo de ${title}`,
    image: null,
    images: [],
    badge: null,
    type: 'post',
    bookSlug: null,
    imagePosition: 'below',
    status: 'published',
    publishedAt: '2025-11-14T21:00:00.000Z',
    author: { name: 'Dasha', avatar: null },
  }
}

describe('rascunhos do composer', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    for (const scope of scopes.splice(0)) scope.stop()
    window.localStorage.clear()
  })

  it('mantém rascunho de novo post ao fechar e o apaga ao cancelar', () => {
    const firstComposer = createComposer()
    firstComposer.openComposer()
    firstComposer.draft.title = 'Rascunho novo'
    firstComposer.draft.content = 'Texto ainda não publicado'
    firstComposer.composerOpen.value = false

    expect(window.localStorage.getItem(NEW_POST_DRAFT_KEY)).not.toBeNull()

    const reopenedComposer = createComposer()
    reopenedComposer.openComposer()
    expect(reopenedComposer.draft.title).toBe('Rascunho novo')
    expect(reopenedComposer.draft.content).toBe('Texto ainda não publicado')
    expect(reopenedComposer.hasDraft.value).toBe(true)

    expect(reopenedComposer.closeComposer()).toBe(true)
    expect(window.localStorage.getItem(NEW_POST_DRAFT_KEY)).toBeNull()

    reopenedComposer.openComposer()
    expect(reopenedComposer.draft.title).toBe('')
    expect(reopenedComposer.draft.content).toBe('')
  })

  it('assume post publicado quando o rascunho salvo é anterior ao campo status', () => {
    window.localStorage.setItem(NEW_POST_DRAFT_KEY, JSON.stringify({
      version: 1,
      // Formato anterior ao campo `status`: a chave simplesmente não existia.
      draft: {
        title: 'Rascunho legado',
        description: '',
        content: 'Texto antigo',
        badge: '',
        type: '',
        bookSlug: '',
        imagePosition: 'below',
        images: [],
      },
      editingSlug: null,
    }))

    const composer = createComposer()
    composer.openComposer()

    expect(composer.draft.title).toBe('Rascunho legado')
    expect(composer.draft.status).toBe('published')
  })

  it('mantém rascunhos separados por slug e descarta a edição sem fechar o composer', () => {
    const composer = createComposer()
    const postA = post('post-a', 'Post A')
    const postB = post('post-b', 'Post B')

    composer.startEditing(postA)
    composer.draft.title = 'Rascunho A'
    composer.composerOpen.value = false

    composer.startEditing(postB)
    expect(composer.draft.title).toBe('Post B')
    composer.draft.description = 'Rascunho B'
    composer.composerOpen.value = false

    composer.startEditing(postA)
    expect(composer.draft.title).toBe('Rascunho A')
    expect(composer.hasDraft.value).toBe(true)
    expect(Object.keys(window.localStorage)
      .filter(key => key.startsWith(POST_DRAFT_STORAGE_PREFIX))).toHaveLength(2)

    expect(composer.discardEditingDraft()).toBe(true)
    expect(composer.composerOpen.value).toBe(true)
    expect(composer.draft.title).toBe('Post A')
    expect(composer.draft.description).toBe('Descrição de Post A')
    expect(composer.draft.content).toBe('Conteúdo de Post A')
    expect(composer.hasDraft.value).toBe(false)
    expect(window.localStorage.getItem(`${POST_DRAFT_STORAGE_PREFIX}post-a`)).toBeNull()

    composer.composerOpen.value = false
    composer.startEditing(postB)
    expect(composer.draft.title).toBe('Post B')
    expect(composer.draft.description).toBe('Rascunho B')
  })
})
