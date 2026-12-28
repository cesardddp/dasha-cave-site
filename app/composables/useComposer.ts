import { reactive, ref, watch } from 'vue'
import type { GqlPostSummary } from '~/graphql/graphql-env'
import { MAX_POST_IMAGES } from '~/composables/useImageUpload'
import {
  DEFAULT_POST_IMAGE_POSITION,
  DEFAULT_POST_STATUS,
  POST_IMAGE_POSITIONS,
  POST_STATUSES,
  normalizePostImagePosition,
  normalizePostStatus,
  type PostImagePosition,
  type PostStatus,
} from '~~/shared/utils/post-types'
import { getErrorMessage } from '~~/shared/utils/error-message'

const NEW_POST_DRAFT_KEY = 'dasha-cave:blog-post-draft:v1:new'
const POST_DRAFT_STORAGE_PREFIX = 'dasha-cave:blog-post-draft:v1:post:'

export interface DraftPost {
  title: string
  description: string
  content: string
  badge: string
  type: string
  bookSlug: string
  imagePosition: PostImagePosition
  status: PostStatus
  images: string[]
}

interface StoredComposerDraft {
  version: 1
  draft: DraftPost
}

function createEmptyDraft(): DraftPost {
  return {
    title: '',
    description: '',
    content: '',
    badge: '',
    type: '',
    bookSlug: '',
    imagePosition: DEFAULT_POST_IMAGE_POSITION,
    status: DEFAULT_POST_STATUS,
    images: [],
  }
}

/** Cópias sempre passam por aqui, então rascunhos salvos antes do campo `status` ganham o padrão. */
function copyDraft(source: DraftPost): DraftPost {
  return {
    ...source,
    status: normalizePostStatus(source.status),
    images: [...source.images],
  }
}

function isDraftPost(value: unknown): value is DraftPost {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false

  const candidate = value as Record<string, unknown>
  return typeof candidate.title === 'string'
    && typeof candidate.description === 'string'
    && typeof candidate.content === 'string'
    && typeof candidate.badge === 'string'
    && typeof candidate.type === 'string'
    && typeof candidate.bookSlug === 'string'
    && POST_IMAGE_POSITIONS.includes(candidate.imagePosition as PostImagePosition)
    // Rascunhos salvos antes do campo `status` continuam válidos e são normalizados na cópia.
    && (candidate.status === undefined || POST_STATUSES.includes(candidate.status as PostStatus))
    && Array.isArray(candidate.images)
    && candidate.images.every(image => typeof image === 'string')
}

function isStoredComposerDraft(value: unknown): value is StoredComposerDraft {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false

  const candidate = value as Record<string, unknown>
  return candidate.version === 1 && isDraftPost(candidate.draft)
}

export function useComposer() {
  const draft = reactive<DraftPost>(createEmptyDraft())
  const composerOpen = ref(false)
  const editingSlug = ref<string | null>(null)
  const activeDraftKey = ref<string | null>(null)
  const hasDraft = ref(false)
  const draftStorageError = ref('')
  const composerError = ref('')
  const submitting = ref(false)
  const showAdvanced = ref(false)
  const draftStorageBlocked = ref(false)
  let editingBaseDraft: DraftPost | null = null
  let applyingDraft = false

  function reportDraftStorageError(message: string) {
    draftStorageError.value = message
    draftStorageBlocked.value = true
  }

  function readStoredDraft(key: string): DraftPost | null {
    if (!import.meta.client) return null

    let serialized: string | null
    try {
      serialized = window.localStorage.getItem(key)
    }
    catch {
      reportDraftStorageError('Não foi possível acessar o rascunho salvo neste navegador. As alterações podem não ser persistidas.')
      return null
    }

    if (serialized === null) return null

    let stored: unknown
    try {
      stored = JSON.parse(serialized) as unknown
    }
    catch {
      reportDraftStorageError('O rascunho salvo está inválido e foi preservado para evitar perda. Ele não será sobrescrito.')
      return null
    }

    if (!isStoredComposerDraft(stored)) {
      reportDraftStorageError('O rascunho salvo está inválido e foi preservado para evitar perda. Ele não será sobrescrito.')
      return null
    }

    return copyDraft(stored.draft)
  }

  function saveStoredDraft() {
    const key = activeDraftKey.value
    if (!import.meta.client || !key || draftStorageBlocked.value) return

    try {
      const stored: StoredComposerDraft = { version: 1, draft: copyDraft(draft) }
      window.localStorage.setItem(key, JSON.stringify(stored))
      hasDraft.value = true
      draftStorageError.value = ''
    }
    catch {
      reportDraftStorageError('Não foi possível salvar o rascunho no navegador. Salve o post ou copie o conteúdo antes de fechar.')
    }
  }

  function removeStoredDraft(key: string | null): boolean {
    if (!import.meta.client || !key) return true

    try {
      window.localStorage.removeItem(key)
      draftStorageError.value = ''
      draftStorageBlocked.value = false
      return true
    }
    catch {
      reportDraftStorageError('Não foi possível descartar o rascunho salvo. Ele continua neste navegador; tente novamente.')
      return false
    }
  }

  function applyDraft(nextDraft: DraftPost) {
    applyingDraft = true
    Object.assign(draft, copyDraft(nextDraft))
    applyingDraft = false
  }

  function activateDraft(key: string, fallbackDraft: DraftPost) {
    if (activeDraftKey.value === key) {
      composerError.value = ''
      composerOpen.value = true
      return
    }

    activeDraftKey.value = key
    draftStorageError.value = ''
    draftStorageBlocked.value = false
    composerError.value = ''

    const storedDraft = readStoredDraft(key)
    applyDraft(storedDraft ?? fallbackDraft)
    hasDraft.value = storedDraft !== null
    composerOpen.value = true
  }

  watch(draft, () => {
    if (!composerOpen.value || applyingDraft) return
    saveStoredDraft()
  }, { deep: true, flush: 'sync' })

  function validateComposer(state: Partial<DraftPost>) {
    const errors: { name: string, message: string }[] = []
    if (!state.title?.trim()) errors.push({ name: 'title', message: 'Informe um título.' })
    else if (state.title.trim().length > 160) errors.push({ name: 'title', message: 'Use no máximo 160 caracteres.' })
    if (!state.content?.trim()) errors.push({ name: 'content', message: 'Escreva o conteúdo do post.' })
    if (state.description && state.description.length > 300) errors.push({ name: 'description', message: 'Use no máximo 300 caracteres.' })
    if ((state.images?.length ?? 0) > MAX_POST_IMAGES) {
      errors.push({ name: 'images', message: `Use no máximo ${MAX_POST_IMAGES} imagens.` })
    }
    return errors
  }

  function resetDraft() {
    applyDraft(createEmptyDraft())
    editingSlug.value = null
    activeDraftKey.value = null
    hasDraft.value = false
    draftStorageBlocked.value = false
    editingBaseDraft = null
    composerError.value = ''
  }

  function openComposer() {
    editingSlug.value = null
    activateDraft(NEW_POST_DRAFT_KEY, createEmptyDraft())
  }

  function closeComposer() {
    if (!removeStoredDraft(activeDraftKey.value)) return false

    composerOpen.value = false
    showAdvanced.value = false
    resetDraft()
    return true
  }

  function discardEditingDraft() {
    if (!editingSlug.value || !editingBaseDraft) return false
    if (!removeStoredDraft(activeDraftKey.value)) return false

    applyDraft(editingBaseDraft)
    hasDraft.value = false
    composerError.value = ''
    return true
  }

  watch(composerOpen, (open) => {
    if (!open) showAdvanced.value = false
  })

  /** Publica direto ou guarda como rascunho, conforme o status pedido pelo botão. */
  async function submitPost(status: PostStatus = draft.status) {
    const errors = validateComposer(draft)
    if (errors.length) {
      composerError.value = errors[0]?.message ?? 'Revise os dados do post.'
      return false
    }

    submitting.value = true
    composerError.value = ''
    const editing = editingSlug.value
    const body = {
      title: draft.title.trim(),
      description: draft.description.trim(),
      content: draft.content.trim(),
      badge: draft.badge.trim() || undefined,
      images: [...draft.images],
      type: draft.type.trim() || undefined,
      bookSlug: draft.bookSlug.trim() || undefined,
      imagePosition: draft.imagePosition,
      status,
    }

    try {
      if (editing) {
        await $fetch(`/api/posts/${editing}`, { method: 'PUT', body })
      }
      else {
        await $fetch('/api/posts', { method: 'POST', body })
      }
      removeStoredDraft(activeDraftKey.value)
      composerOpen.value = false
      showAdvanced.value = false
      resetDraft()
      return true
    }
    catch (error) {
      composerError.value = getErrorMessage(error, editing
        ? 'Não foi possível salvar as alterações.'
        : status === 'draft'
          ? 'Não foi possível salvar o rascunho.'
          : 'Não foi possível publicar o post.')
      return false
    }
    finally {
      submitting.value = false
    }
  }

  function startEditing(post: GqlPostSummary) {
    editingBaseDraft = {
      title: post.title,
      description: post.description,
      content: post.content ?? '',
      badge: post.badge ?? '',
      type: post.type ?? '',
      bookSlug: post.bookSlug ?? '',
      imagePosition: normalizePostImagePosition(post.imagePosition),
      status: normalizePostStatus(post.status),
      images: post.images?.length ? [...post.images] : post.image ? [post.image] : [],
    }
    editingSlug.value = post.slug
    activateDraft(`${POST_DRAFT_STORAGE_PREFIX}${encodeURIComponent(post.slug)}`, editingBaseDraft)
  }

  return {
    draft,
    composerOpen,
    editingSlug,
    hasDraft,
    draftStorageError,
    composerError,
    submitting,
    showAdvanced,
    validateComposer,
    openComposer,
    closeComposer,
    discardEditingDraft,
    resetDraft,
    submitPost,
    startEditing,
  }
}
