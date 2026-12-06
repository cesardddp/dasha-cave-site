<script setup lang="ts">
// Imagens enviadas ficam em `/api/posts/images/...` e são servidas pela API.
// O IPX (`/_ipx/`) só resolve arquivos de `public/`, então essas imagens
// precisam de um `<img>` normal — o mesmo truque usado em `BookCoverImage`.
const props = defineProps<{
  src: string
  alt: string
  imgClass?: string
  loading?: 'lazy' | 'eager'
  /** Trava a imagem em um quadrado, sem recortar o conteúdo. */
  square?: boolean
  /** `small` deixa a imagem compacta, usada no feed do blog. */
  size?: 'full' | 'small'
}>()

const isApiImage = computed(() => props.src.startsWith('/api/'))
const loading = computed(() => props.loading ?? 'lazy')
const classes = computed(() => [
  props.imgClass,
  {
    'post-image--square': props.square,
    'post-image--small': props.size === 'small',
  },
])
</script>

<template>
  <div
    v-if="square"
    class="post-image-frame"
    :class="{ 'post-image-frame--small': size === 'small' }"
  >
    <!-- Cópia desfocada da própria imagem preenchendo as sobras: a imagem
         inteira aparece e o quadrado nunca fica com faixas vazias. -->
    <span
      class="post-image-frame__blur"
      :style="{ backgroundImage: `url('${src}')` }"
      aria-hidden="true"
    />
    <img
      v-if="isApiImage"
      :class="classes"
      :src="src"
      :alt="alt"
      :loading="loading"
    >
    <NuxtImg
      v-else
      :class="classes"
      :src="src"
      :alt="alt"
      :loading="loading"
    />
  </div>
  <img
    v-else-if="isApiImage"
    :class="classes"
    :src="src"
    :alt="alt"
    :loading="loading"
  >
  <NuxtImg
    v-else
    :class="classes"
    :src="src"
    :alt="alt"
    :loading="loading"
  />
</template>

<style scoped>
/* Quadrado de tamanho fixo: a imagem ocupa o espaço sem ser recortada. */
.post-image-frame {
  position: relative;
  display: block;
  width: 100%;
  max-width: 30rem;
  aspect-ratio: 1 / 1;
  margin: 0.75rem auto;
  border-radius: 10px;
  overflow: hidden;
  isolation: isolate;
}

.post-image-frame--small {
  max-width: 12rem;
  margin-inline: 0;
  margin:auto;
  margin-bottom: 1rem;
}

.post-image-frame__blur {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  filter: blur(18px) saturate(1.1);
  transform: scale(1.12);
  opacity: 0.55;
}

/* Especificidade maior que a regra de `imgClass` da página, que define
   margem e raio próprios. */
.post-image-frame .post-image--square {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  margin: 0;
  border-radius: 0;
  object-fit: contain;
}
</style>
