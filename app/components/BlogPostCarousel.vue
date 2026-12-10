<script setup lang="ts">
const props = defineProps<{
  images: string[]
  alt: string
  /** `small` deixa o carrossel compacto, usado no feed do blog. */
  size?: 'full' | 'small'
}>()

// O composable exige ao menos um slide, então normalizamos a lista antes.
const slides = computed(() => props.images.filter(Boolean))

const {
  activeSlide,
  selectSlide,
  showNextSlide,
  showPreviousSlide,
  startSwipe,
  finishSwipe,
  cancelSwipe,
} = useCarousel(() => Math.max(slides.value.length, 1))
</script>

<template>
  <figure
    v-if="slides.length"
    class="post-carousel"
    :class="{ 'post-carousel--small': size === 'small' }"
  >
    <div
      class="post-carousel__viewport"
      @pointerdown="startSwipe"
      @pointerup="finishSwipe"
      @pointercancel="cancelSwipe"
    >
      <div
        class="post-carousel__track"
        :style="{ transform: `translateX(-${activeSlide * 100}%)` }"
      >
        <div
          v-for="(image, index) in slides"
          :key="image"
          class="post-carousel__slide"
        >
          <!-- Versão desfocada da própria imagem preenchendo as sobras quando
               ela não é quadrada: nada de recorte. -->
          <span
            class="post-carousel__blur"
            :style="{ backgroundImage: `url('${image}')` }"
            aria-hidden="true"
          />
          <PostImage
            img-class="post-carousel__image"
            :src="image"
            :alt="slides.length > 1 ? `${alt} — imagem ${index + 1}` : alt"
            :loading="index === 0 ? 'eager' : 'lazy'"
          />
        </div>
      </div>

      <!-- Bordas clicáveis: quem não é quadrada ganha faixas laterais que
           também navegam. Duplicam as setas, então ficam fora da árvore de
           acessibilidade. -->
      <button
        v-if="slides.length > 1"
        type="button"
        class="post-carousel__edge post-carousel__edge--prev"
        aria-hidden="true"
        tabindex="-1"
        @click="showPreviousSlide"
      />
      <button
        v-if="slides.length > 1"
        type="button"
        class="post-carousel__edge post-carousel__edge--next"
        aria-hidden="true"
        tabindex="-1"
        @click="showNextSlide"
      />
    </div>

    <div v-if="slides.length > 1" class="post-carousel__dots">
      <button
        type="button"
        class="post-carousel__arrow post-carousel__arrow--prev"
        aria-label="Imagem anterior"
        @click="showPreviousSlide"
      >
        ‹
      </button>

      <div class="post-carousel__dots-list">
        <button
          v-for="(image, index) in slides"
          :key="image"
          type="button"
          class="post-carousel__dot"
          :class="{ 'post-carousel__dot--active': activeSlide === index }"
          :aria-label="`Ir para imagem ${index + 1}`"
          :aria-current="activeSlide === index ? 'true' : undefined"
          @click="selectSlide(index)"
        />
      </div>

      <button
        type="button"
        class="post-carousel__arrow post-carousel__arrow--next"
        aria-label="Próxima imagem"
        @click="showNextSlide"
      >
        ›
      </button>
    </div>
  </figure>
</template>

<style scoped>
.post-carousel {
  margin: 0.75rem 0;
}

.post-carousel__viewport {
  position: relative;
  overflow: hidden;
  border-radius: .5vmax;
  touch-action: pan-y;
  /* Mesmo formato do resto do blog: quadrado e com largura máxima. */
  width: 100%;
  max-width: 30rem;
  min-width: 0;
  margin-inline: auto;
}

.post-carousel--small .post-carousel__viewport {
  max-width: 12rem;
}

.post-carousel__track {
  display: flex;
  transition: transform 0.35s ease;
}

.post-carousel__slide {
  position: relative;
  flex: 0 0 100%;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  isolation: isolate;
}

.post-carousel__blur {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  filter: blur(18px) saturate(1.1);
  transform: scale(1.12);
  opacity: 0.55;
}

.post-carousel__image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  /* `contain` mostra a imagem inteira; as sobras ficam com o fundo turvo. */
  object-fit: contain;
}

.post-carousel__edge {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 14%;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.post-carousel__edge--prev {
  left: 0;
}

.post-carousel__edge--next {
  right: 0;
}

.post-carousel__edge:hover,
.post-carousel__edge:focus-visible {
  background: linear-gradient(to right, rgb(6 8 9 / 35%), transparent);
  outline: none;
}

.post-carousel__edge--next:hover,
.post-carousel__edge--next:focus-visible {
  background: linear-gradient(to left, rgb(6 8 9 / 35%), transparent);
}

.post-carousel__dots {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  margin-top: 0.6rem;
}

.post-carousel__dots-list {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.post-carousel__arrow {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 1.55rem;
  height: 1.55rem;
  padding: 0;
  border: 1px solid rgb(255 255 255 / 18%);
  border-radius: 50%;
  background: rgb(6 8 9 / 70%);
  color: #fff;
  font-size: 0.9rem;
  line-height: 1;
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease;
}

.post-carousel__arrow:hover,
.post-carousel__arrow:focus-visible {
  border-color: #00ffaa;
  color: #00ffaa;
  outline: none;
}

.post-carousel__dot {
  width: 8px;
  height: 8px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgb(255 255 255 / 30%);
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
}

.post-carousel__dot:hover,
.post-carousel__dot--active {
  background: #00ffaa;
  transform: scale(1.15);
}
</style>
