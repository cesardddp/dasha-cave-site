<script setup lang="ts">
import type { Book } from '#shared/types/book'

const props = withDefaults(defineProps<{
  book: Book
  imgClass?: string
  width?: number
  height?: number
  eager?: boolean
}>(), {
  imgClass: '',
  width: 300,
  height: 430,
  eager: false,
})

const alt = computed(() => props.book.imageAlt || `Capa de ${props.book.title}`)
const isUploaded = computed(() => props.book.image?.startsWith('/api/books/images/') ?? false)
const loading = computed(() => (props.eager ? 'eager' : 'lazy'))
</script>

<template>
  <img
    v-if="isUploaded"
    :class="imgClass"
    :src="book.image"
    :alt="alt"
    :width="width"
    :height="height"
    :loading="loading"
  >
  <NuxtImg
    v-else-if="book.image"
    :class="imgClass"
    :src="book.image"
    :alt="alt"
    :width="width"
    :height="height"
    :loading="loading"
  />
  <span v-else class="book-cover-placeholder">Capa a adicionar</span>
</template>

<style scoped>
.book-cover-placeholder {
  display: grid;
  min-height: 12rem;
  place-items: center;
  border: 1px dashed rgb(255 255 255 / 55%);
  border-radius: 0.75rem;
  color: rgb(255 255 255 / 75%);
  font-size: 0.8rem;
}
</style>
