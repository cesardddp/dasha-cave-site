import { reactive, ref, watch } from 'vue'
import type { GqlPostSummary } from '~/graphql/graphql-env'
import { MAX_POST_IMAGES } from '~/composables/useImageUpload'
import {
  DEFAULT_POST_IMAGE_POSITION,
  normalizePostImagePosition,
  type PostImagePosition,
} from '~~/shared/utils/post-types'
import { getErrorMessage } from '~~/shared/utils/error-message'

export interface DraftPost {
  title: string
  description: string
  content: string
  badge: string
  type: string
  bookSlug: string
  imagePosition: PostImagePosition
  images: string[]
}

export function useComposer() {
  const draft = reactive<DraftPost>({
    title: '',
    description: '',
    content: '',
    badge: '',
    type: '',
    bookSlug: '',
    imagePosition: DEFAULT_POST_IMAGE_POSITION,
    images: [],
  })
  const composerOpen = ref(false)
  const editingSlug = ref<string | null>(null)
  const composerError = ref('')
  const submitting = ref(false)
  const showAdvanced = ref(false)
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
    Object.assign(draft, {
      title: '',
      description: '',
      content: '',
      badge: '',
      type: '',
      bookSlug: '',
      imagePosition: DEFAULT_POST_IMAGE_POSITION,
      images: [],
    })
    editingSlug.value = null
    composerError.value = ''
  }

  function openComposer() {
    composerError.value = ''
    composerOpen.value = true
  }

  function closeComposer() {
    composerOpen.value = false
    showAdvanced.value = false
    resetDraft()
  }

  watch(composerOpen, (open) => {
    if (!open) {
      showAdvanced.value = false
      resetDraft()
    }
  })

  async function submitPost() {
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
    }

    try {
      if (editing) {
        await $fetch(`/api/posts/${editing}`, { method: 'PUT', body })
      }
      else {
        await $fetch('/api/posts', { method: 'POST', body })
      }
      closeComposer()
      return true
    }
    catch (error) {
      composerError.value = getErrorMessage(error, editing
        ? 'Não foi possível salvar as alterações.'
        : 'Não foi possível publicar o post.')
      return false
    }
    finally {
      submitting.value = false
    }
  }

  function startEditing(post: GqlPostSummary) {
    Object.assign(draft, {
      title: post.title,
      description: post.description,
      content: post.content ?? '',
      badge: post.badge ?? '',
      type: post.type ?? '',
      bookSlug: post.bookSlug ?? '',
      imagePosition: normalizePostImagePosition(post.imagePosition),
      images: post.images?.length ? [...post.images] : post.image ? [post.image] : [],
    })
    editingSlug.value = post.slug
    composerError.value = ''
    composerOpen.value = true
  }

  return {
    draft,
    composerOpen,
    editingSlug,
    composerError,
    submitting,
    showAdvanced,
    validateComposer,
    openComposer,
    closeComposer,
    resetDraft,
    submitPost,
    startEditing,
  }
}
