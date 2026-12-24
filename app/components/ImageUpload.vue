<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { MAX_POST_IMAGES, type useImageUpload } from '~/composables/useImageUpload'

const props = defineProps<{
  imageUpload: ReturnType<typeof useImageUpload>
}>()

const imageFileInput = useTemplateRef<HTMLInputElement>('imageFileInput')

const {
  images,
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
} = props.imageUpload

function openImagePicker() {
  imageFileInput.value?.click()
}
</script>

<template>
  <section class="composer__image" aria-label="Imagens do post">
    <div class="composer__image-head">
      <span>Imagens do post ({{ images.length }}/{{ MAX_POST_IMAGES }})</span>
      <span class="composer__image-hint">Duas ou mais viram carrossel no feed.</span>
    </div>

    <div class="composer__image-add">
      <UInput
        v-model="imageUrlDraft"
        placeholder="URL da imagem"
        class="w-full"
        @keyup.enter.prevent="addImageByUrl"
      />
      <UButton type="button" color="neutral" variant="outline" size="sm" @click="addImageByUrl">
        Adicionar URL
      </UButton>
    </div>

    <div class="composer__image-upload">
      <span>Enviar imagem (JPEG, PNG ou WebP, até 5 MB)</span>
      <UButton
        type="button"
        icon="i-lucide-upload"
        :disabled="uploadingImage"
        @click="openImagePicker"
      >
        Adicionar imagem
      </UButton>
      <input
        ref="imageFileInput"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        class="sr-only"
        aria-label="Selecionar arquivos de imagem"
        :disabled="uploadingImage"
        @change="uploadImage"
      >
    </div>

    <UButton
      color="neutral"
      variant="outline"
      size="sm"
      :aria-expanded="imageBucketOpen"
      aria-controls="post-image-bucket"
      :disabled="bucketLoading"
      @click="toggleImageBucket"
    >
      {{ imageBucketOpen ? 'Fechar bucket de imagens' : 'Escolher imagem do bucket' }}
    </UButton>

    <ul v-if="images.length" class="composer__image-list">
      <li
        v-for="(image, index) in images"
        :key="image"
        class="composer__image-preview"
      >
        <img :src="image" :alt="`Imagem ${index + 1} do post`">
        <div class="composer__image-preview-info">
          <code>{{ image }}</code>
          <UButton
            color="neutral"
            variant="ghost"
            size="xs"
            @click="removeDraftImage(index)"
          >
            Remover
          </UButton>
        </div>
      </li>
    </ul>

    <p v-if="uploadingImage" class="composer__image-status" role="status">
      Enviando imagem…
    </p>
    <p v-if="imageError" class="composer__error" role="alert">
      {{ imageError }}
    </p>

    <section
      v-if="imageBucketOpen"
      id="post-image-bucket"
      class="composer__image-bucket"
      aria-label="Bucket de imagens de posts"
    >
      <p v-if="bucketLoading" role="status">
        Carregando imagens…
      </p>
      <p v-else-if="!imageAssets.length">
        Ainda não há imagens. Envie uma imagem para começar.
      </p>
      <div v-else class="composer__image-grid">
        <button
          v-for="image in imageAssets"
          :key="image.filename"
          type="button"
          class="composer__image-option"
          :class="{ 'composer__image-option--active': images.includes(image.url) }"
          :aria-label="`Selecionar ${image.filename}`"
          :aria-pressed="images.includes(image.url)"
          @click="togglePostImage(image)"
        >
          <img :src="image.url" :alt="image.filename" loading="lazy">
          <span>{{ image.filename }}</span>
        </button>
      </div>
    </section>
  </section>
</template>

<style scoped>
.composer__image-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.4rem;
  font-size: 0.78rem;
  color: rgb(255 255 255 / 85%);
}

.composer__image-hint {
  font-size: 0.7rem;
  color: rgb(255 255 255 / 55%);
}

.composer__image-add {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.composer__image-list {
  display: grid;
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.composer__image {
  display: grid;
  gap: 0.65rem;
  padding: 0.85rem;
  border: 1px solid rgb(255 255 255 / 10%);
  border-radius: 12px;
  background: rgb(0 0 0 / 20%);
}

.composer__image-upload {
  display: grid;
  gap: 0.4rem;
  font-size: 0.8rem;
  color: rgb(255 255 255 / 70%);
}

.composer__image-status {
  margin: 0;
  color: rgb(255 255 255 / 70%);
  font-size: 0.8rem;
}

.composer__image-preview {
  display: grid;
  grid-template-columns: 88px 1fr;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem;
  border: 1px solid rgb(255 255 255 / 10%);
  border-radius: 10px;
  background: rgb(255 255 255 / 3%);
}

.composer__image-preview img {
  width: 100%;
  height: 64px;
  border-radius: 8px;
  object-fit: cover;
}

.composer__image-preview-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.composer__image-preview-info code {
  overflow-wrap: anywhere;
  font-size: 0.7rem;
  opacity: 0.65;
}

.composer__image-bucket {
  display: grid;
  gap: 0.6rem;
}

.composer__image-bucket > p {
  margin: 0;
  color: rgb(255 255 255 / 70%);
  font-size: 0.8rem;
}

.composer__image-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 0.6rem;
}

.composer__image-option {
  display: grid;
  gap: 0.35rem;
  padding: 0.4rem;
  border: 1px solid rgb(255 255 255 / 12%);
  border-radius: 10px;
  background: rgb(255 255 255 / 4%);
  color: #fff;
  text-align: left;
  cursor: pointer;
}

.composer__image-option img {
  width: 100%;
  aspect-ratio: 4 / 3;
  border-radius: 6px;
  object-fit: cover;
}

.composer__image-option span {
  overflow-wrap: anywhere;
  font-size: 0.65rem;
  opacity: 0.7;
}

.composer__image-option:hover,
.composer__image-option--active {
  border-color: #00ffaa;
  background: rgb(0 255 170 / 12%);
}
</style>
