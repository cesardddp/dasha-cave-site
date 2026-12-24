<script setup lang="ts">
import { NuxtLink } from '#components'
import type { Book } from '#shared/types/book'
import {
  isBookPreorderHidden,
  visibleBookSubtitle,
} from '~~/shared/utils/book-visibility'
import { useCarousel } from '~/composables/useCarousel'

const props = defineProps<{
  // Lista externa: usada pelo editor de livros para pré-visualizar o carrossel
  // com o rascunho ainda não salvo. Sem ela, o componente busca a própria lista.
  books?: Book[]
  // No preview não há navegação para o livro nem escrita na URL.
  preview?: boolean
}>()

// A vitrine de livros no topo do blog busca a própria lista: a página não
// precisa saber de livros para exibi-los. Se a API falhar ou vier vazia,
// o componente simplesmente não renderiza nada.
const { data: fetchedBooks } = await useFetch<Book[]>('/api/books', {
  key: 'blog-books',
  immediate: props.books === undefined,
})

const bookList = computed(() => props.books ?? fetchedBooks.value ?? [])

const route = useRoute()
const router = useRouter()

// O livro em exibição vive na URL (?livro=slug) para sobreviver à ida até a
// página do livro e ao Voltar do navegador.
function requestedSlideIndex() {
  if (props.preview) return 0

  const requested = route.query.livro
  if (typeof requested !== 'string' || !requested) return 0

  const index = bookList.value.findIndex(book => book.slug === requested)
  return index >= 0 ? index : 0
}

// useCarousel recebe a contagem como getter: a lista chega de forma assíncrona,
// então o número de slides só é conhecido depois do fetch.
const {
  activeSlide,
  cancelSwipe,
  finishSwipe,
  selectSlide,
  startSwipe,
} = useCarousel(() => Math.max(bookList.value.length, 1), {
  initialSlide: requestedSlideIndex,
})

const activeBook = computed(() => bookList.value[activeSlide.value] ?? bookList.value[0])

watch(activeSlide, (index) => {
  if (props.preview || !import.meta.client) return

  const slug = bookList.value[index]?.slug
  if (!slug || route.query.livro === slug) return

  // replace: trocar de livro não deve empilhar entradas no histórico.
  router.replace({ query: { ...route.query, livro: slug } })
})

function stageColorStyle(book: Book) {
  // O palco carrega só a cor do livro ativo, usada pelo texto e pelo CTA.
  return { '--book-accent': book.accent || '#1a8173' }
}

function bookColorVars(book: Book) {
  const accent = book.accent || '#1a8173'
  return {
    '--book-accent': accent,
    // O brilho tem cor própria: sem uma terceira cor configurada, cai na primária.
    '--book-glow-accent': book.glowAccent || accent,
  }
}

function bookImageAlt(book: Book) {
  return book.imageAlt || `Capa de ${book.title}`
}

function bookAriaLabel(book: Book) {
  return book.slug === 'eu-fui-uma-boa-garota' && !isBookPreorderHidden(book.slug)
    ? 'Conheça Eu Fui uma Boa Garota?, em pré-venda e lançamento'
    : `Conheça ${book.title}`
}

function isUploadedCover(image: string | undefined) {
  return Boolean(image?.startsWith('/api/books/images/'))
}

// Posição de cada capa em relação à ativa, sempre pelo caminho mais curto,
// para o carrossel girar nos dois sentidos.
function slideOffset(index: number) {
  const count = bookList.value.length
  if (count <= 1) return 0

  let offset = index - activeSlide.value
  const half = count / 2
  if (offset > half) offset -= count
  else if (offset < -half) offset += count

  return offset
}

// Duas capas de cada lado aparecem: a vizinha imediata e a seguinte, que fica
// parcialmente cortada pela borda do palco. O resto fica escondido.
function slideClass(index: number) {
  const offset = slideOffset(index)
  if (offset === 0) return 'book-carousel__slide--active'
  if (offset === -1) return 'book-carousel__slide--prev'
  if (offset === 1) return 'book-carousel__slide--next'
  if (offset === -2) return 'book-carousel__slide--far-prev'
  if (offset === 2) return 'book-carousel__slide--far-next'
  return 'book-carousel__slide--far'
}

// A segunda capa de cada lado anda menos que dois passos inteiros: assim ela
// encosta na vizinha e ainda sobra palco para ela aparecer na borda.
function slidePosition(offset: number) {
  const distance = Math.abs(offset)
  if (distance <= 1) return offset
  return Math.sign(offset) * (distance === 2 ? 1.5 : 2.25)
}

function slideStyle(index: number) {
  const offset = slideOffset(index)
  const distance = Math.abs(offset)
  const scale = distance === 0 ? 1 : distance === 1 ? 0.78 : 0.62
  const imageOpacity = distance === 0 ? 1 : distance === 1 ? 0.75 : 0.5

  // Cada capa mantém o contorno e o brilho do seu próprio livro; só a
  // intensidade muda conforme a capa se aproxima do centro.
  const tier = distance === 0 ? 0 : distance === 1 ? 1 : 2

  return {
    ...bookColorVars(bookList.value[index]!),
    '--slide-pos': String(slidePosition(offset)),
    '--slide-scale': String(scale),
    '--slide-image-opacity': String(imageOpacity),
    '--slide-border-strength': String([95, 84, 72][tier]),
    '--slide-glow-strength': String([70, 60, 48][tier]),
    '--slide-glow-blur': `${[34, 28, 22][tier]}px`,
    '--slide-glow-offset': `${[16, 12, 8][tier]}px`,
  }
}

function slideDirectionLabel(index: number) {
  return slideOffset(index) < 0 ? 'Livro anterior' : 'Próximo livro'
}

function slideDirectionArrow(index: number) {
  return slideOffset(index) < 0 ? '‹' : '›'
}

// As capas laterais são botões: clicar nelas só centraliza o livro, sem abrir
// a página dele. A capa central continua sendo o link para o livro.
function handleSlideClick(index: number) {
  if (index === activeSlide.value) return
  selectSlide(index)
}
</script>

<template>
  <section
    v-if="activeBook"
    class="book-carousel"
    aria-label="Livros"
    aria-roledescription="carrossel"
  >
    <div class="book-carousel__heading">
      <h2 class="book-carousel__title">
        Livros
      </h2>
      <NuxtLink v-if="!preview" class="book-carousel__all" to="/livros">
        Ver todos
      </NuxtLink>
    </div>

    <div
      class="book-carousel__stage"
      :style="stageColorStyle(activeBook)"
      @pointerdown="startSwipe"
      @pointerup="finishSwipe"
      @pointercancel="cancelSwipe"
    >
      <div class="book-carousel__track">
        <article
          v-for="(book, index) in bookList"
          :key="book.slug"
          class="book-carousel__slide"
          :class="slideClass(index)"
          :style="slideStyle(index)"
          :aria-label="`Livro ${index + 1} de ${bookList.length}`"
          :aria-current="index === activeSlide ? 'true' : undefined"
        >
          <component
            :is="index === activeSlide && !preview ? NuxtLink : 'button'"
            class="book-carousel__cover"
            :class="{
              'book-carousel__cover--side': index !== activeSlide,
              'book-carousel__cover--preview': index === activeSlide && preview,
            }"
            :type="index === activeSlide && !preview ? undefined : 'button'"
            :to="index === activeSlide && !preview ? `/livros/${book.slug}` : undefined"
            :aria-label="index === activeSlide ? bookAriaLabel(book) : slideDirectionLabel(index)"
            :tabindex="index === activeSlide && !preview ? undefined : -1"
            @click="handleSlideClick(index)"
          >
            <img
              v-if="isUploadedCover(book.image)"
              class="book-carousel__cover-image"
              :src="book.image"
              :alt="bookImageAlt(book)"
              width="300"
              height="430"
              loading="lazy"
            >
            <NuxtImg
              v-else-if="book.image"
              class="book-carousel__cover-image"
              :src="book.image"
              :alt="bookImageAlt(book)"
              :placeholder="[300, 430]"
              width="300"
              height="430"
              loading="lazy"
            />
            <span v-else class="book-carousel__cover-placeholder">Capa a adicionar</span>
            <span
              v-if="index !== activeSlide && Math.abs(slideOffset(index)) <= 2"
              class="book-carousel__side-hint"
              aria-hidden="true"
            >{{ slideDirectionArrow(index) }}</span>
          </component>
        </article>
      </div>

      <Transition name="book-info" mode="out-in">
        <div
          :key="activeBook.slug"
          class="book-carousel__info"
          aria-live="polite"
        >
          <p v-if="visibleBookSubtitle(activeBook)" class="book-carousel__kicker">
            {{ visibleBookSubtitle(activeBook) }}
          </p>
          <h3 class="book-carousel__book-title">
            {{ activeBook.title }}
          </h3>
          <p v-if="activeBook.synopsis[0]" class="book-carousel__synopsis">
            {{ activeBook.synopsis[0] }}
          </p>
          <NuxtLink
            v-if="!preview"
            class="book-carousel__cta"
            :to="`/livros/${activeBook.slug}`"
          >
            Conhecer o livro
          </NuxtLink>
          <span v-else class="book-carousel__cta book-carousel__cta--preview">
            Conhecer o livro
          </span>
        </div>
      </Transition>
    </div>
  </section>
</template>

<style scoped>
.book-carousel {
  margin-top: .25rem;
  margin-bottom: 1.25rem;
}

.book-carousel__heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.book-carousel__title {
  margin: 0;
  font-size: 0.8rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  opacity: 0.65;
}

.book-carousel__all {
  color: #00ffaa;
  font-size: 0.8rem;
  text-decoration: none;
}

.book-carousel__all:hover {
  text-decoration: underline;
}

.book-carousel__stage {
  --cover-width: 104px;
  --slide-step: 118px;

  position: relative;
  padding: 0.35rem 0 0.5rem;
  overflow: hidden;
  touch-action: pan-y;
}

.book-carousel__track {
  position: relative;
  height: calc(var(--cover-width) * 430 / 300 + 0.25rem);
}

/* Cada capa fica posicionada pelo deslocamento até a ativa, então a troca de
   slide é só uma mudança de transform: a capa do meio desliza para o lado. */
.book-carousel__slide {
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--cover-width);
  transform:
    translate(-50%, -50%)
    translateX(calc(var(--slide-pos) * var(--slide-step)))
    scale(var(--slide-scale));
  transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.book-carousel__slide--active {
  z-index: 3;
}

.book-carousel__slide--prev,
.book-carousel__slide--next {
  z-index: 2;
}

/* Segunda capa de cada lado: fica mais longe e mais apagada que a vizinha,
   mas ainda dentro do palco para indicar que o carrossel continua. */
.book-carousel__slide--far-prev,
.book-carousel__slide--far-next {
  z-index: 1;
}

.book-carousel__slide--far {
  visibility: hidden;
  pointer-events: none;
}

/* Cada capa carrega o próprio contorno e o próprio brilho (vindos do slide),
   para a cor do livro central não vazar para os vizinhos. */
.book-carousel__cover {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 300 / 430;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--book-accent) calc(var(--slide-border-strength, 70) * 1%), transparent);
  border-radius: 0;
  background: rgb(0 0 0 / 35%);
  box-shadow: 0 var(--slide-glow-offset, 8px) var(--slide-glow-blur, 22px) color-mix(in srgb, var(--book-glow-accent) calc(var(--slide-glow-strength, 55) * 1%), transparent);
  transition: border-color 320ms ease, box-shadow 320ms ease;
}

/* Capas laterais são botões de navegação: herdam a aparência da capa, mas
   perdem o cromo padrão do <button>. */
.book-carousel__cover--side {
  padding: 0;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

/* No preview a capa central não navega: vira um <button> só para manter o
   mesmo elemento, mas sem cromo nem cursor de clique. */
.book-carousel__cover--preview {
  padding: 0;
  color: inherit;
  font: inherit;
  cursor: default;
}

.book-carousel__slide--prev .book-carousel__cover:hover,
.book-carousel__slide--next .book-carousel__cover:hover,
.book-carousel__slide--far-prev .book-carousel__cover:hover,
.book-carousel__slide--far-next .book-carousel__cover:hover {
  border-color: color-mix(in srgb, var(--book-accent) 95%, transparent);
}

/* Seta sobre a capa lateral: indica que clicar ali só navega o carrossel. */
.book-carousel__side-hint {
  position: absolute;
  top: 50%;
  left: 50%;
  display: grid;
  place-items: center;
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 0;
  background: rgb(6 8 9 / 45%);
  color: #fff;
  font-size: 1.4rem;
  line-height: 1;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

/* Nas capas laterais só a imagem apaga; o contorno e o brilho continuam sendo
   os do próprio livro, apenas com menos intensidade. */
.book-carousel__cover-image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: var(--slide-image-opacity, 1);
  transition: opacity 320ms ease;
}

.book-carousel__cover-placeholder {
  padding: 0.35rem;
  color: rgb(255 255 255 / 55%);
  font-size: 0.65rem;
  opacity: var(--slide-image-opacity, 1);
  text-align: center;
  transition: opacity 320ms ease;
}

.book-carousel__info {
  display: grid;
  justify-items: center;
  gap: 0.25rem;
  margin-top: 0.6rem;
  text-align: center;
}

.book-carousel__kicker {
  margin: 0;
  color: #00ffaa;
  font-size: 0.64rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.book-carousel__book-title {
  margin: 0;
  font-size: 1.05rem;
  line-height: 1.2;
}

.book-carousel__synopsis {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: rgb(255 255 255 / 72%);
  font-size: 0.82rem;
  line-height: 1.45;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.book-carousel__cta {
  justify-self: center;
  margin-top: 0.2rem;
  padding: 0.35rem 0.75rem;
  border: 1px solid color-mix(in srgb, var(--book-accent) 75%, transparent);
  border-radius: 0.5vmax;
  color: #fff;
  font-size: 0.78rem;
  text-decoration: none;
  transition: background 0.2s ease, border-color 0.2s ease;
}

.book-carousel__cta:hover {
  border-color: #00ffaa;
  background: color-mix(in srgb, var(--book-accent) 45%, transparent);
}

/* No preview o CTA é só uma amostra visual: não navega nem reage ao hover. */
.book-carousel__cta--preview,
.book-carousel__cta--preview:hover {
  border-color: color-mix(in srgb, var(--book-accent) 75%, transparent);
  background: transparent;
  cursor: default;
}

.book-carousel__all:focus-visible,
.book-carousel__cta:focus-visible,
.book-carousel__cover:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 3px;
}

.book-info-enter-active,
.book-info-leave-active {
  transition: opacity 220ms ease, transform 220ms ease;
}

.book-info-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.book-info-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

@media (min-width: 480px) {
  .book-carousel__stage {
    --cover-width: 128px;
    --slide-step: 152px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .book-info-enter-active,
  .book-info-leave-active,
  .book-carousel__slide,
  .book-carousel__cover,
  .book-carousel__cover-image,
  .book-carousel__cover-placeholder,
  .book-carousel__cta {
    transition: none;
  }
}
</style>
