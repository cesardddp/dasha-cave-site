import { readonly, ref, type Ref } from 'vue'
import { getErrorMessage } from '~~/shared/utils/error-message'

export const MAX_POST_IMAGES = 8

export interface PostImageAsset {
  filename: string
  url: string
}

export function useImageUpload(images: Ref<string[]>) {
  const imageAssets = ref<PostImageAsset[]>([])
  const imageBucketOpen = ref(false)
  const bucketLoading = ref(false)
  const uploadingImage = ref(false)
  const imageError = ref('')
  const imageUrlDraft = ref('')

  function addDraftImage(url: string) {
    if (!url || images.value.includes(url)) return
    if (images.value.length >= MAX_POST_IMAGES) {
      imageError.value = `Envie no máximo ${MAX_POST_IMAGES} imagens por post.`
      return
    }
    images.value = [...images.value, url]
  }

  function removeDraftImage(index: number) {
    images.value = images.value.filter((_, imageIndex) => imageIndex !== index)
  }

  function addImageByUrl() {
    const url = imageUrlDraft.value.trim()
    if (!url) return
    imageError.value = ''
    addDraftImage(url)
    imageUrlDraft.value = ''
  }

  async function uploadImage(event: Event) {
    const input = event.target
    if (!(input instanceof HTMLInputElement) || !input.files?.length) return

    uploadingImage.value = true
    imageError.value = ''
    try {
      for (const file of Array.from(input.files)) {
        const formData = new FormData()
        formData.append('image', file)
        const response = await $fetch<{ image: string }>('/api/posts/image', {
          method: 'POST',
          body: formData,
        })
        addDraftImage(response.image)
      }
      if (imageBucketOpen.value) await loadImageBucket()
    }
    catch (error) {
      imageError.value = getErrorMessage(error, 'Não foi possível enviar a imagem.')
    }
    finally {
      uploadingImage.value = false
      input.value = ''
    }
  }

  async function loadImageBucket() {
    bucketLoading.value = true
    imageError.value = ''
    try {
      imageAssets.value = await $fetch<PostImageAsset[]>('/api/posts/images')
    }
    catch (error) {
      imageError.value = getErrorMessage(error, 'Não foi possível carregar as imagens.')
    }
    finally {
      bucketLoading.value = false
    }
  }

  async function toggleImageBucket() {
    imageBucketOpen.value = !imageBucketOpen.value
    if (imageBucketOpen.value) await loadImageBucket()
  }

  function togglePostImage(image: PostImageAsset) {
    imageError.value = ''
    const index = images.value.indexOf(image.url)
    if (index >= 0) removeDraftImage(index)
    else addDraftImage(image.url)
  }

  function resetDraft() {
    imageUrlDraft.value = ''
    imageError.value = ''
  }

  return {
    images: readonly(images),
    imageAssets,
    imageBucketOpen,
    bucketLoading,
    uploadingImage,
    imageError,
    imageUrlDraft,
    addImageByUrl,
    removeDraftImage,
    uploadImage,
    toggleImageBucket,
    togglePostImage,
    resetDraft,
  }
}
