<script setup lang="ts">
// Bloco de mídia do post: carrossel quando há 2+ imagens, imagem única quando
// há só uma. Centralizado aqui para o feed e a página do post compartilharem
// o mesmo formato quadrado e a mesma regra de tamanho.
const props = defineProps<{
  images: string[]
  alt: string
  imgClass?: string
  size?: 'full' | 'small'
}>()

const slides = computed(() => props.images.filter(Boolean))
</script>

<template>
  <BlogPostCarousel
    v-if="slides.length > 1"
    :images="slides"
    :alt="alt"
    :size="size"
  />
  <PostImage
    v-else-if="slides.length === 1"
    :img-class="imgClass"
    :src="slides[0]"
    :alt="alt"
    :size="size"
    square
    loading="lazy"
  />
</template>
