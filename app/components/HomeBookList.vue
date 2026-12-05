<script setup lang="ts">
import type { Book, BookExtra } from '#shared/types/book'
import { bookExtraPostLink } from '~~/shared/utils/post-types'
import { useBookCatalogView } from '~/composables/useBookCatalogView'

const props = defineProps<{ books: Book[] }>()

const { view, setView } = useBookCatalogView()

const totalBooks = computed(() => props.books.length)

// O carrossel grande cuida do próprio índice: useCarousel recebe a contagem
// como getter porque a lista chega de forma assíncrona.
const carousel = useCarousel(() => Math.max(totalBooks.value, 1))

const carouselIndex = computed(() => carousel.activeSlide.value)

const carouselBook = computed(() => props.books[carouselIndex.value])

const imageCardClasses: Record<string, string> = {
  'eu-fui-uma-boa-garota': 'home-page__image-link--eu-fui',
  'trick-me': 'home-page__image-link--trick-me',
  'la-calamita': 'home-page__image-la-calamita',
  afrodite: 'home-page__image-afrodite-ri',
  'o-parque-dos-pecados': 'home-page__image-parque',
}

interface MobileTitleArt {
  src: string
  width: number
  height: number
}

// Wide title art used by the mobile cards; falls back to the book cover when absent.
const mobileTitleArts: Record<string, MobileTitleArt> = {
  'eu-fui-uma-boa-garota': { src: '/imagens/eu-fui-uma-boa-garota/banner.webp', width: 300, height: 404 },
  'trick-me': { src: '/imagens/titulo_capa_trick_me.webp', width: 300, height: 169 },
  'la-calamita': { src: '/imagens/titulo_capa_la_calamita.webp', width: 300, height: 178 },
  afrodite: { src: '/imagens/titulo_capa_afrodite.webp', width: 300, height: 86 },
  'o-parque-dos-pecados': { src: '/imagens/titulo_parque_dos_pecados.webp', width: 1451, height: 749 },
}

const mobileCards = computed(() =>
  props.books.map(book => ({ book, art: mobileTitleArts[book.slug] })),
)

function imageCardClass(slug: string) {
  return imageCardClasses[slug] ?? ''
}

function bookColorStyle(book?: Book) {
  return {
    '--book-accent': book?.accent ?? '#1a8173',
    '--book-glow-accent': book?.glowAccent || book?.accent || '#1a8173',
  }
}

function bookImageAlt(book: Book) {
  return book.imageAlt || `Capa de ${book.title}`
}

function bookAriaLabel(book: Book) {
  return book.slug === 'eu-fui-uma-boa-garota'
    ? 'Conheça Eu Fui uma Boa Garota?, em pré-venda e lançamento'
    : `Conheça ${book.title}`
}

function bookSynopsis(book: Book) {
  return book.synopsis.join(' ').trim()
}

function bookThemeList(book: Book) {
  return book.themes.join(' · ')
}

// Posição de cada capa em relação à ativa, sempre pelo caminho mais curto,
// para o carrossel girar nos dois sentidos.
function slideOffset(index: number) {
  const count = totalBooks.value
  if (count <= 1) return 0

  let offset = index - carouselIndex.value
  const half = count / 2
  if (offset >= half) offset -= count
  else if (offset < -half) offset += count

  return offset
}

// Duas capas de cada lado aparecem: a vizinha imediata e a seguinte, que fica
// parcialmente cortada pela borda do carrossel. O resto fica escondido.
function slideClass(index: number) {
  const offset = slideOffset(index)
  if (offset === 0) return 'home-page__carousel-slide--active'
  if (offset === -1) return 'home-page__carousel-slide--prev'
  if (offset === 1) return 'home-page__carousel-slide--next'
  if (offset === -2) return 'home-page__carousel-slide--far-prev'
  if (offset === 2) return 'home-page__carousel-slide--far-next'

  return 'home-page__carousel-slide--far'
}

// A segunda capa de cada lado anda menos que dois passos inteiros: assim ela
// encosta na vizinha e ainda sobra espaco para aparecer na borda.
function slidePosition(offset: number) {
  const distance = Math.abs(offset)
  if (distance <= 1) return offset

  return Math.sign(offset) * (distance === 2 ? 1.5 : 2.25)
}

function slideStyle(index: number) {
  const offset = slideOffset(index)
  const distance = Math.abs(offset)
  const tier = Math.min(Math.max(Math.round(distance), 0), 2)

  return {
    '--slide-pos': String(slidePosition(offset)),
    '--slide-scale': String([1, 0.78, 0.62][tier]),
    '--slide-image-opacity': String([1, 0.75, 0.5][tier]),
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

// A descrição vive sobre a capa central: o clique alterna entre fixada visível
// ('open') e fixada oculta ('closed'). O mouse não revela a ficha.
type OverlayState = 'auto' | 'open' | 'closed'

const overlayState = ref<OverlayState>('auto')

// A descrição se mostra sozinha ao abrir o carrossel e a cada troca de livro.
// A capa fica sozinha por um instante, depois a ficha entra por cima aos
// poucos e se recolhe. Assim o usuário vê onde ela fica sem depender de
// passar o mouse ou clicar.
const PEEK_REVEAL_DELAY = 700
const PEEK_DURATION = 3000
const peekActive = ref(false)
// Durante a espera inicial a capa fica sozinha: a ficha ainda não é visível.
const peekRevealed = ref(false)

// A ficha está visível quando fixada ('open') ou quando o aviso automático já
// começou a revelá-la. Antes disso o clique deve abrir, não fechar.
const descriptionVisible = computed(
  () => overlayState.value === 'open' || peekRevealed.value,
)
let peekTimer: ReturnType<typeof setTimeout> | undefined
let peekRevealTimer: ReturnType<typeof setTimeout> | undefined

function stopPeek() {
  peekActive.value = false
  peekRevealed.value = false
  if (peekTimer) {
    clearTimeout(peekTimer)
    peekTimer = undefined
  }
  if (peekRevealTimer) {
    clearTimeout(peekRevealTimer)
    peekRevealTimer = undefined
  }
}

async function playPeek() {
  stopPeek()
  await nextTick()
  peekActive.value = true
  peekRevealTimer = setTimeout(() => {
    peekRevealed.value = true
    peekRevealTimer = undefined
  }, PEEK_REVEAL_DELAY)
  peekTimer = setTimeout(() => {
    stopPeek()
  }, PEEK_DURATION)
}

watch([view, carouselIndex], () => {
  overlayState.value = 'auto'
  stopPeek()
  if (view.value === 'carrossel') void playPeek()
})

onMounted(() => {
  if (view.value === 'carrossel') void playPeek()
})

onBeforeUnmount(stopPeek)

function coverToggleLabel(book: Book) {
  return descriptionVisible.value
    ? `Ocultar descrição de ${book.title}`
    : `Mostrar descrição de ${book.title}`
}

function toggleDescription() {
  const wasVisible = descriptionVisible.value
  stopPeek()
  overlayState.value = wasVisible ? 'closed' : 'open'
}

// Clicar na descrição visível a oculta; links continuam navegáveis.
function handleOverlayClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (target?.closest('a')) return
  stopPeek()
  overlayState.value = 'closed'
}

// As capas laterais só centralizam o livro; a descrição é papel da capa central.
function handleSlideClick(index: number) {
  if (index === carouselIndex.value) return
  carousel.selectSlide(index)
}

const carouselSection = ref<HTMLElement | null>(null)

// Ao interagir, o carrossel vai para o centro da tela e recebe o foco: assim a
// roda do mouse e as setas passam a agir no carrossel, não na página.
function focusCarousel() {
  const section = carouselSection.value
  if (!section) return

  const reduceMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  section.scrollIntoView?.({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' })
  section.focus?.({ preventScroll: true })
}

function handleCarouselPointerDown(event: PointerEvent) {
  carousel.startSwipe(event)
  focusCarousel()
}

// Com a ficha visível, a roda do mouse rola a descrição em vez da página.
function handleCarouselWheel(event: WheelEvent) {
  if (!descriptionVisible.value) return

  const scroller = carouselSection.value?.querySelector<HTMLElement>(
    '.home-page__carousel-overlay-scroll',
  )
  if (!scroller || scroller.scrollHeight <= scroller.clientHeight + 1) return

  const atTop = scroller.scrollTop <= 0
  const atBottom =
    scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1
  if ((event.deltaY < 0 && atTop) || (event.deltaY > 0 && atBottom)) return

  event.preventDefault()

  // Rolar durante o aviso significa que o usuário quer ler: fixa a ficha.
  if (peekActive.value) {
    stopPeek()
    overlayState.value = 'open'
  }

  scroller.scrollTop += event.deltaY
}

function handleDotClick(index: number) {
  carousel.selectSlide(index)
  focusCarousel()
}

function extraKindLabel(extra: BookExtra) {
  if (extra.kind === 'post' && extra.postSlug) return 'Post do blog'
  if (extra.kind === 'link' && extra.url) return 'Link externo'

  return 'Conteúdo extra'
}

function extraPostLink(extra: BookExtra, bookSlug: string) {
  return extra.postSlug ? bookExtraPostLink(extra.postSlug, bookSlug) : '#'
}
</script>

<template>
  <div class="home-book-list" :data-view="view">
    <section v-if="view === 'estante'" class="home-page__books home-page__books--mobile" aria-label="Livros">
      <NuxtLink
        v-for="card in mobileCards"
        :key="card.book.slug"
        class="home-page__image-link"
        :class="imageCardClass(card.book.slug)"
        :to="`/livros/${card.book.slug}`"
        :aria-label="bookAriaLabel(card.book)"
        :style="bookColorStyle(card.book)"
      >
        <NuxtImg
          v-if="card.art"
          :src="card.art.src"
          :alt="bookImageAlt(card.book)"
          :placeholder="[card.art.width, card.art.height]"
          :width="card.art.width"
          :height="card.art.height"
        />
        <img
          v-else-if="card.book.image?.startsWith('/api/books/images/')"
          class="home-page__mobile-cover"
          :src="card.book.image"
          :alt="bookImageAlt(card.book)"
          width="300"
          height="430"
          loading="lazy"
        >
        <NuxtImg
          v-else-if="card.book.image"
          class="home-page__mobile-cover"
          :src="card.book.image"
          :alt="bookImageAlt(card.book)"
          width="300"
          height="430"
          loading="lazy"
        />
        <span v-else class="home-page__book-cover-placeholder">Capa a adicionar</span>
        <span
          v-if="card.book.slug === 'eu-fui-uma-boa-garota'"
          class="home-page__launch-badge"
          aria-hidden="true"
        >
          <span>Pré-venda</span>
          <span>Lançamento</span>
        </span>
        <span v-if="card.book.slug === 'la-calamita'" class="home-page__blood" aria-hidden="true">
          <span v-for="drop in 10" :key="drop" class="home-page__blood-drop" />
        </span>
      </NuxtLink>
    </section>

    <section v-if="view === 'estante'" class="home-page__books home-page__books--desktop" aria-label="Livros">
      <NuxtLink
        v-for="book in books"
        :key="book.slug"
        class="home-page__image-link"
        :class="imageCardClass(book.slug)"
        :to="`/livros/${book.slug}`"
        :aria-label="bookAriaLabel(book)"
        :style="bookColorStyle(book)"
      >
        <img
          v-if="book.image?.startsWith('/api/books/images/')"
          class="home-page__book-cover"
          :src="book.image"
          :alt="bookImageAlt(book)"
          width="300"
          height="430"
          loading="lazy"
        >
        <NuxtImg
          v-else-if="book.image"
          class="home-page__book-cover"
          :src="book.image"
          :alt="bookImageAlt(book)"
          width="300"
          height="430"
          loading="lazy"
        />
        <span v-else class="home-page__book-cover-placeholder">Capa a adicionar</span>
        <span
          v-if="book.slug === 'eu-fui-uma-boa-garota'"
          class="home-page__launch-badge"
          aria-hidden="true"
        >
          <span>Pré-venda</span>
          <span>Lançamento</span>
        </span>
        <span v-if="book.slug === 'la-calamita'" class="home-page__blood" aria-hidden="true">
          <span v-for="drop in 10" :key="drop" class="home-page__blood-drop" />
        </span>
      </NuxtLink>
    </section>

    <section
      v-else-if="view === 'lista'"
      class="home-page__books--lista"
      aria-label="Lista de livros"
    >
      <ul class="home-page__list">
        <li
          v-for="book in books"
          :key="book.slug"
          class="home-page__list-item"
          :style="bookColorStyle(book)"
        >
          <NuxtLink
            class="home-page__list-cover-link"
            :to="`/livros/${book.slug}`"
            :aria-label="bookAriaLabel(book)"
            tabindex="-1"
          >
            <BookCoverImage
              class="home-page__list-cover"
              :book="book"
              :width="110"
              :height="160"
            />
          </NuxtLink>

          <div class="home-page__list-body">
            <h2 class="home-page__list-title">
              <NuxtLink :to="`/livros/${book.slug}`">
                {{ book.title }}
              </NuxtLink>
            </h2>
            <p v-if="book.subtitle" class="home-page__list-subtitle">
              {{ book.subtitle }}
            </p>
            <p v-if="book.themes.length" class="home-page__list-themes">
              {{ bookThemeList(book) }}
            </p>
            <p class="home-page__list-synopsis">
              {{ bookSynopsis(book) }}
            </p>
          </div>

          <NuxtLink
            class="home-page__list-cta"
            :to="`/livros/${book.slug}`"
          >
            Ver livro
          </NuxtLink>
        </li>
      </ul>
    </section>

    <section
      v-else-if="view === 'carrossel'"
      ref="carouselSection"
      class="home-page__books--carrossel"
      aria-label="Livros em carrossel"
      aria-roledescription="carrossel"
      tabindex="0"
      @keydown="carousel.handleKeydown"
      @pointerdown="handleCarouselPointerDown"
      @pointerup="carousel.finishSwipe"
      @pointercancel="carousel.cancelSwipe"
      @wheel="handleCarouselWheel"
      :style="{ '--peek-delay': `${PEEK_REVEAL_DELAY}ms` }"
    >
      <div
        class="home-page__carousel-stage"
        :style="bookColorStyle(carouselBook)"
      >
        <div class="home-page__carousel-track">
          <article
            v-for="(book, index) in books"
            :key="book.slug"
            class="home-page__carousel-slide"
            :class="slideClass(index)"
            :style="[slideStyle(index), bookColorStyle(book)]"
            :aria-label="`Livro ${index + 1} de ${totalBooks}`"
            :aria-current="index === carouselIndex ? 'true' : undefined"
          >
            <div
              v-if="index === carouselIndex"
              class="home-page__carousel-cover home-page__carousel-cover--active"
              role="button"
              tabindex="0"
              :aria-label="coverToggleLabel(book)"
              :aria-expanded="descriptionVisible"
              aria-controls="carousel-book-info"
              @click="toggleDescription"
              @keydown.enter.prevent="toggleDescription"
              @keydown.space.prevent="toggleDescription"
            >
              <BookCoverImage
                class="home-page__carousel-cover-image"
                :book="book"
                :eager="true"
              />
              <div
                id="carousel-book-info"
                class="home-page__carousel-overlay"
                :class="[
                  `home-page__carousel-overlay--${overlayState}`,
                  { 'home-page__carousel-overlay--peek': peekActive },
                ]"
                @click.stop="handleOverlayClick"
              >
                <div class="home-page__carousel-overlay-scroll">
                  <article class="home-page__carousel-info" aria-live="polite">
                    <h2 class="home-page__carousel-title">
                      {{ book.title }}
                    </h2>
                    <p v-if="book.subtitle" class="home-page__carousel-subtitle">
                      {{ book.subtitle }}
                    </p>
                    <p v-if="book.themes.length" class="home-page__carousel-themes">
                      {{ bookThemeList(book) }}
                    </p>
                    <p class="home-page__carousel-synopsis">
                      {{ bookSynopsis(book) }}
                    </p>
                    <ul
                      v-if="book.details.length"
                      class="home-page__carousel-details"
                      aria-label="Detalhes do livro"
                    >
                      <li v-for="detail in book.details" :key="detail">
                        {{ detail }}
                      </li>
                    </ul>
                    <p v-if="book.ageRating" class="home-page__carousel-age-rating">
                      {{ book.ageRating }}
                    </p>

                    <section
                      v-if="book.extras?.length"
                      class="home-page__carousel-extras"
                      aria-labelledby="carousel-extras-title"
                    >
                      <h3 id="carousel-extras-title" class="home-page__carousel-extras-title">
                        Conteúdos extras
                      </h3>
                      <ul class="home-page__carousel-extras-list">
                        <li
                          v-for="(extra, extraIndex) in book.extras ?? []"
                          :key="`${extra.kind}-${extraIndex}`"
                        >
                          <NuxtLink
                            v-if="extra.kind === 'post' && extra.postSlug"
                            class="home-page__carousel-extra"
                            :to="extraPostLink(extra, book.slug)"
                          >
                            <span class="home-page__carousel-extra-kind">{{ extraKindLabel(extra) }}</span>
                            <span class="home-page__carousel-extra-title">{{ extra.title }}</span>
                            <span v-if="extra.description" class="home-page__carousel-extra-description">{{ extra.description }}</span>
                          </NuxtLink>
                          <a
                            v-else-if="extra.kind === 'link' && extra.url"
                            class="home-page__carousel-extra"
                            :href="extra.url"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <span class="home-page__carousel-extra-kind">{{ extraKindLabel(extra) }}</span>
                            <span class="home-page__carousel-extra-title">{{ extra.title }}</span>
                            <span v-if="extra.description" class="home-page__carousel-extra-description">{{ extra.description }}</span>
                          </a>
                          <div v-else class="home-page__carousel-extra">
                            <span class="home-page__carousel-extra-kind">{{ extraKindLabel(extra) }}</span>
                            <span class="home-page__carousel-extra-title">{{ extra.title }}</span>
                            <span v-if="extra.description" class="home-page__carousel-extra-description">{{ extra.description }}</span>
                          </div>
                        </li>
                      </ul>
                    </section>
                  </article>
                </div>

                <NuxtLink
                  class="home-page__carousel-cta"
                  :to="`/livros/${book.slug}`"
                  :aria-label="bookAriaLabel(book)"
                >
                  Conhecer o livro
                </NuxtLink>
              </div>
            </div>
            <button
              v-else
              type="button"
              class="home-page__carousel-cover home-page__carousel-cover--side"
              :aria-label="slideDirectionLabel(index)"
              tabindex="-1"
              @click="handleSlideClick(index)"
            >
              <BookCoverImage
                class="home-page__carousel-cover-image"
                :book="book"
              />
              <span
                v-if="Math.abs(slideOffset(index)) <= 2"
                class="home-page__carousel-side-hint"
                aria-hidden="true"
              >{{ slideDirectionArrow(index) }}</span>
            </button>
          </article>
        </div>

      </div>

      <div class="home-page__carousel-dots" role="tablist" aria-label="Escolher livro">
        <button
          v-for="(book, index) in books"
          :key="book.slug"
          type="button"
          role="tab"
          class="home-page__carousel-dot"
          :class="{ 'home-page__carousel-dot--active': index === carouselIndex }"
          :aria-label="`Ir para ${book.title}`"
          :aria-selected="index === carouselIndex"
          @click="handleDotClick(index)"
        />
      </div>
    </section>

    <BookViewSwitcher
      v-if="books.length"
      :current="view"
      @select="setView"
    />
  </div>
</template>

<style scoped>
.home-book-list {
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: center;
}

.home-page__image-link {
  box-sizing: border-box;
  display: block;
  width: min(100%, 320px);
  margin: 0.5rem auto;
  border: 1px solid color-mix(in srgb, var(--book-accent) 70%, transparent);
  border-radius: 25px;
  box-shadow: 0 4px 15px rgb(0 0 0 / 35%);
  transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}

.home-page__image-link {
  position: relative;
  overflow: hidden;
  padding: 0.75rem 1rem;
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--book-accent) 76%, #080808),
    color-mix(in srgb, var(--book-glow-accent) 76%, #080808)
  );
}

.home-page__books {
  display: flex;
  width: min(100%, 320px);
  flex-direction: column;
}

.home-page__books--desktop {
  display: none;
}

.home-page__book-cover {
  position: relative;
  z-index: 1;
  display: block;
  width: 100%;
  max-height: 430px;
  aspect-ratio: 300 / 430;
  object-fit: contain;
}

.home-page__book-cover-placeholder {
  position: relative;
  z-index: 1;
  display: grid;
  min-height: 12rem;
  place-items: center;
  border: 1px dashed rgb(255 255 255 / 55%);
  border-radius: 0.75rem;
  color: rgb(255 255 255 / 75%);
  font-size: 0.8rem;
}

.home-page__launch-badge {
  position: absolute;
  z-index: 2;
  top: 0.8rem;
  left: 0.8rem;
  display: grid;
  gap: 0.08rem;
  min-width: 6.7rem;
  padding: 0.45rem 0.65rem;
  border: 1px solid #ffe6da;
  border-radius: 0.25rem 0.25rem 0.55rem 0.25rem;
  background: linear-gradient(145deg, #a21c50, #61113b);
  box-shadow: 0 3px 12px rgb(22 3 12 / 55%);
  color: #fff4e8;
  font-size: 0.72rem;
  line-height: 1.15;
  text-align: center;
  text-shadow: 0 1px 2px rgb(0 0 0 / 45%);
  transform-origin: center center;
  animation: launch-badge-bounce 0.75s ease-in-out infinite alternate;
}

.home-page__launch-badge span:first-child {
  font-size: 0.8rem;
  font-weight: 900;
  text-transform: uppercase;
}

.home-page__launch-badge span:last-child {
  font-weight: 700;
}

.home-page__image-la-calamita {
  isolation: isolate;
}

.home-page__blood {
  position: absolute;
  z-index: 1;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.home-page__blood-drop {
  position: absolute;
  top: -20px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #c8102e;
  animation: blood-drip 2.2s cubic-bezier(1, 0, 0.91, 0.19) infinite;
}

.home-page__blood-drop::before {
  position: absolute;
  top: -12px;
  left: 0;
  width: 0;
  height: 0;
  border-right: 4px solid transparent;
  border-bottom: 16px solid #c8102e;
  border-left: 4px solid transparent;
  content: "";
}

.home-page__blood-drop:nth-child(1) { left: 6%; animation-delay: 0s; }
.home-page__blood-drop:nth-child(2) { left: 18%; animation-delay: 0.25s; }
.home-page__blood-drop:nth-child(3) { left: 30%; animation-delay: 0.55s; }
.home-page__blood-drop:nth-child(4) { left: 42%; animation-delay: 0.15s; }
.home-page__blood-drop:nth-child(5) { left: 54%; animation-delay: 0.7s; }
.home-page__blood-drop:nth-child(6) { left: 66%; animation-delay: 0.35s; }
.home-page__blood-drop:nth-child(7) { left: 78%; animation-delay: 0.9s; }
.home-page__blood-drop:nth-child(8) { left: 90%; animation-delay: 0.2s; }
.home-page__blood-drop:nth-child(9) { left: 50%; animation-delay: 0.45s; }
.home-page__blood-drop:nth-child(10) { left: 72%; animation-delay: 0.8s; }

.home-page__image-link img {
  display: block;
  width: 100%;
  height: auto;
}

.home-page__mobile-cover {
  position: relative;
  z-index: 1;
  max-height: 26rem;
  object-fit: contain;
}

.home-page__image-la-calamita::before {
  position: absolute;
  z-index: 0;
  inset: 0;
  background-image: url("/imagens/titulo_capa_la_calamita_fundo_personagens.webp");
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
  content: "";
  opacity: 0.65;
  pointer-events: none;
}

.home-page__image-la-calamita img {
  position: relative;
  z-index: 1;
}

.home-page__image-afrodite-ri {
  isolation: isolate;
  border-color: color-mix(in srgb, var(--book-accent) 70%, transparent);
  background: linear-gradient(135deg, var(--book-accent), var(--book-glow-accent));
  box-shadow: 0 4px 15px rgb(0 0 0 / 55%), 0 0 12px color-mix(in srgb, var(--book-accent) 30%, transparent);
}

.home-page__image-afrodite-ri::before {
  position: absolute;
  z-index: 0;
  inset: 0;
  background-image: url("/imagens/titulo_capa_afrodite_fundo_presonagens.webp");
  background-position: center top;
  background-repeat: no-repeat;
  background-size: cover;
  content: "";
  opacity: 0.65;
  pointer-events: none;
}

.home-page__image-afrodite-ri img {
  position: relative;
  z-index: 1;
}

.home-page__image-parque {
  isolation: isolate;
  border-color: color-mix(in srgb, var(--book-accent) 70%, transparent);
  background: linear-gradient(135deg, var(--book-accent), var(--book-glow-accent));
  box-shadow: 0 4px 15px rgb(0 0 0 / 55%), 0 0 12px color-mix(in srgb, var(--book-accent) 30%, transparent);
}

.home-page__image-parque::before {
  position: absolute;
  z-index: 0;
  inset: 0;
  background-image: url("/imagens/titulo_parque_dos_pecados_personagens.webp");
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
  content: "";
  opacity: 0.65;
  pointer-events: none;
}

.home-page__image-parque img {
  position: relative;
  z-index: 1;
}

.home-page__image-link--eu-fui {
  border-color: color-mix(in srgb, var(--book-accent) 75%, transparent);
  background: linear-gradient(145deg, var(--book-accent), var(--book-glow-accent));
  box-shadow: 0 4px 15px rgb(0 0 0 / 35%);
}

.home-page__image-link--eu-fui:hover {
  border-color: color-mix(in srgb, var(--book-accent) 75%, #fff);
  background: linear-gradient(
    145deg,
    color-mix(in srgb, var(--book-accent) 75%, #fff),
    color-mix(in srgb, var(--book-glow-accent) 80%, #080808)
  );
  box-shadow: 0 0 18px color-mix(in srgb, var(--book-accent) 55%, transparent);
}

.home-page__image-link--trick-me {
  isolation: isolate;
  border-color: color-mix(in srgb, var(--book-accent) 70%, transparent);
  background: linear-gradient(135deg, var(--book-accent), var(--book-glow-accent));
  box-shadow: 0 4px 15px rgb(0 0 0 / 55%), 0 0 12px color-mix(in srgb, var(--book-accent) 30%, transparent);
}

.home-page__image-link--trick-me::before {
  position: absolute;
  z-index: 0;
  inset: 0;
  background-image: url("/imagens/titulo_capa_trick_me_fundo_trix.webp");
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
  content: "";
  opacity: 0.65;
  pointer-events: none;
}

.home-page__image-link--trick-me img {
  position: relative;
  z-index: 1;
}

.home-page__image-link:hover {
  transform: translateY(-2px);
}

.home-page__image-la-calamita:hover {
  border-color: color-mix(in srgb, var(--book-accent) 75%, #fff);
  background: linear-gradient(135deg, var(--book-accent), var(--book-glow-accent));
  box-shadow: 0 0 15px color-mix(in srgb, var(--book-accent) 45%, transparent);
}

.home-page__image-afrodite-ri:hover {
  border-color: color-mix(in srgb, var(--book-accent) 75%, #fff);
  background: linear-gradient(135deg, var(--book-accent), var(--book-glow-accent));
  box-shadow: 0 0 18px color-mix(in srgb, var(--book-accent) 55%, transparent);
}

.home-page__image-parque:hover {
  border-color: color-mix(in srgb, var(--book-accent) 75%, #fff);
  background: linear-gradient(135deg, var(--book-accent), var(--book-glow-accent));
  box-shadow: 0 0 18px color-mix(in srgb, var(--book-accent) 55%, transparent);
}

.home-page__image-link--trick-me:hover {
  border-color: color-mix(in srgb, var(--book-accent) 75%, #fff);
  background: linear-gradient(135deg, var(--book-accent), var(--book-glow-accent));
  box-shadow: 0 0 18px color-mix(in srgb, var(--book-accent) 55%, transparent);
}

.home-page__image-link:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 3px;
}

@keyframes blood-drip {
  0% { top: -20px; opacity: 1; }
  80% { opacity: 1; }
  100% { top: 100%; opacity: 0; }
}

@keyframes launch-badge-bounce {
  from { transform: rotate(-10deg) translateY(0); }
  to { transform: rotate(-10deg) translateY(-5px); }
}

@media (min-width: 761px) {
  .home-page__books--mobile { display: none; }
  .home-page__books--desktop {
    display: grid;
    width: min(calc(100vw - 2rem), 1100px);
    grid-template-columns: repeat(auto-fit, minmax(180px, 240px));
    justify-content: center;
    justify-items: center;
    gap: 1.5rem;
    margin-inline: auto;
  }
  .home-page__books--desktop .home-page__image-link {
    width: 100%;
    margin: 0;
  }
}

.home-page__list-cta,
.home-page__carousel-cta {
  align-self: flex-start;
  padding: 0.55rem 1.1rem;
  border: 1px solid #00ffaa;
  border-radius: 999px;
  color: #00ffaa;
  font-size: 0.85rem;
  font-weight: 700;
  text-decoration: none;
  transition: background 0.2s ease, color 0.2s ease;
}

.home-page__list-cta:hover,
.home-page__carousel-cta:hover {
  background: #00ffaa;
  color: #06110d;
}


/* Lista com sinopse: linhas horizontais. */
.home-page__books--lista {
  width: min(calc(100vw - 2rem), 900px);
  padding-bottom: 5.5rem;
}

.home-page__list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.home-page__list-item {
  display: grid;
  grid-template-columns: 1fr;
  justify-items: center;
  gap: 0.9rem;
  padding: 1rem;
  border: 1px solid color-mix(in srgb, var(--book-accent) 50%, transparent);
  border-radius: 1rem;
  background: color-mix(in srgb, var(--book-accent) 10%, #080808);
}

.home-page__list-cover-link {
  display: block;
  width: 82px;
  justify-self: center;
}

.home-page__list-cover {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 0.5rem;
}

.home-page__list-body {
  min-width: 0;
  width: 100%;
}

.home-page__list-title {
  margin: 0;
  font-size: 1.05rem;
  line-height: 1.25;
}

.home-page__list-title a {
  color: inherit;
  text-decoration: none;
}

.home-page__list-title a:hover {
  color: #00ffaa;
}

.home-page__list-subtitle {
  margin: 0.15rem 0 0;
  color: rgb(255 255 255 / 72%);
  font-size: 0.82rem;
}

.home-page__list-themes {
  margin: 0.3rem 0 0;
  color: color-mix(in srgb, var(--book-accent) 70%, #fff);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.home-page__list-synopsis {
  display: -webkit-box;
  overflow: hidden;
  margin: 0.4rem 0 0;
  color: rgb(255 255 255 / 82%);
  font-size: 0.85rem;
  line-height: 1.5;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;
}

.home-page__list-cta {
  grid-column: 1 / -1;
  justify-self: center;
  padding: 0.4rem 0.9rem;
  font-size: 0.78rem;
}

/* Carrossel grande: capas em leque com a ficha completa do livro embaixo. */
/* O carrossel ocupa a tela inteira: escapa do padding lateral da página. */
.home-page__books--carrossel {
  width: calc(100% + 2rem);
  margin-inline: -1rem;
  padding-bottom: 4rem;
  touch-action: pan-y;
}

.home-page__books--carrossel:focus-visible {
  outline: 3px solid #00ffaa;
  outline-offset: 4px;
}

.home-page__carousel-stage {
  /* A capa cresce até quase a altura da tela, mantendo a proporção 300/430.
     No celular a capa precisa sobrar espaço lateral: senão as capas vizinhas
     ficam escondidas atrás da ativa e não há como clicar nelas. */
  --cover-width: min(68vw, calc(56vh * 300 / 430));
  --slide-step: calc(var(--cover-width) * 0.78);

  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 0;
  overflow: hidden;
}

.home-page__carousel-track {
  position: relative;
  height: calc(var(--cover-width) * 430 / 300);
}

.home-page__carousel-slide {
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

.home-page__carousel-slide--active {
  z-index: 3;
}

.home-page__carousel-slide--prev,
.home-page__carousel-slide--next {
  z-index: 2;
}

.home-page__carousel-slide--far-prev,
.home-page__carousel-slide--far-next {
  z-index: 1;
}

.home-page__carousel-slide--far {
  visibility: hidden;
  pointer-events: none;
}

.home-page__carousel-cover {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 300 / 430;
  overflow: hidden;
  padding: 0;
  border: 1px solid color-mix(in srgb, var(--book-accent) calc(var(--slide-border-strength, 70) * 1%), transparent);
  border-radius: 0.7rem;
  background: rgb(0 0 0 / 35%);
  box-shadow: 0 var(--slide-glow-offset, 8px) var(--slide-glow-blur, 22px) color-mix(in srgb, var(--book-glow-accent) calc(var(--slide-glow-strength, 55) * 1%), transparent);
  color: inherit;
  font: inherit;
  transition: border-color 320ms ease, box-shadow 320ms ease;
}

.home-page__carousel-cover--side {
  cursor: pointer;
}

.home-page__carousel-cover-image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: var(--slide-image-opacity, 1);
  transition: opacity 320ms ease;
}

.home-page__carousel-cover--active {
  border-color: color-mix(in srgb, var(--book-accent) 90%, transparent);
  border-radius: 1rem;
  background: transparent;
  cursor: pointer;
}

.home-page__carousel-cover--active:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--book-accent) 80%, transparent);
  outline-offset: 4px;
}

.home-page__carousel-overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
  background: linear-gradient(
    180deg,
    rgb(0 0 0 / 55%),
    rgb(0 0 0 / 88%) 45%,
    rgb(0 0 0 / 94%)
  );
  opacity: 0;
  pointer-events: none;
  text-align: left;
  transition: opacity 260ms ease;
}

/* A ficha rola por conta própria, então o CTA fixo nunca cobre o fim do texto. */
.home-page__carousel-overlay-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 1.5rem 1.25rem 1.25rem;
}

/* Visível no foco de teclado, mas sem capturar o clique: a capa continua
   clicável. O mouse não revela a ficha — só o clique alterna. */
.home-page__carousel-cover--active:focus-visible .home-page__carousel-overlay--auto,
.home-page__carousel-cover--active:focus-within .home-page__carousel-overlay--auto {
  opacity: 1;
}

/* Aviso inicial: a capa aparece sozinha por um instante e só depois a ficha
   entra por cima dela, aos poucos. */
.home-page__carousel-overlay--peek {
  animation: home-page-carousel-peek 900ms cubic-bezier(0.4, 0, 0.2, 1)
    var(--peek-delay, 500ms) both;
}

@keyframes home-page-carousel-peek {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

/* Fixada visível: aceita clique e rolagem, inclusive nos links internos. */
.home-page__carousel-overlay--open {
  opacity: 1;
  pointer-events: auto;
}

.home-page__carousel-overlay--closed {
  opacity: 0;
  pointer-events: none;
}

.home-page__carousel-slide--prev .home-page__carousel-cover:hover,
.home-page__carousel-slide--next .home-page__carousel-cover:hover,
.home-page__carousel-slide--far-prev .home-page__carousel-cover:hover,
.home-page__carousel-slide--far-next .home-page__carousel-cover:hover {
  border-color: color-mix(in srgb, var(--book-accent) 95%, transparent);
}

.home-page__carousel-side-hint {
  position: absolute;
  top: 50%;
  left: 50%;
  display: grid;
  width: 1.9rem;
  height: 1.9rem;
  place-items: center;
  border: 1px solid rgb(255 255 255 / 45%);
  border-radius: 50%;
  background: rgb(0 0 0 / 55%);
  color: #fff;
  font-size: 1rem;
  transform: translate(-50%, -50%);
}

.home-page__carousel-info {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 0.65rem;
  padding: 0;
  margin: 0;
}

/* CTA fixo no rodapé da ficha: não rola junto com o texto. */
.home-page__carousel-overlay .home-page__carousel-cta {
  flex: none;
  align-self: center;
  margin: 0 1.25rem 1.1rem;
}

.home-page__carousel-title {
  margin: 0;
  font-size: clamp(1.4rem, 4vw, 2rem);
  line-height: 1.15;
}

.home-page__carousel-subtitle {
  margin: 0;
  color: rgb(255 255 255 / 76%);
  font-size: 0.92rem;
}

.home-page__carousel-themes {
  margin: 0;
  color: color-mix(in srgb, var(--book-accent) 70%, #fff);
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.home-page__carousel-synopsis {
  margin: 0;
  color: rgb(255 255 255 / 88%);
  font-size: 0.94rem;
  line-height: 1.65;
  white-space: pre-line;
}

.home-page__carousel-details {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.home-page__carousel-details li {
  padding: 0.2rem 0.55rem;
  border: 1px solid rgb(255 255 255 / 18%);
  border-radius: 999px;
  color: rgb(255 255 255 / 80%);
  font-size: 0.72rem;
}

.home-page__carousel-age-rating {
  margin: 0;
  color: rgb(255 255 255 / 60%);
  font-size: 0.75rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.home-page__carousel-extras {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-top: 0.35rem;
  border-top: 1px solid rgb(255 255 255 / 12%);
}

.home-page__carousel-extras-title {
  margin: 0;
  color: rgb(255 255 255 / 70%);
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.home-page__carousel-extras-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.home-page__carousel-extra {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 0.75rem;
  background: rgb(0 0 0 / 25%);
  color: inherit;
  text-decoration: none;
  transition: border-color 0.2s ease;
}

a.home-page__carousel-extra:hover {
  border-color: #00ffaa;
}

.home-page__carousel-extra-kind {
  color: #00ffaa;
  font-size: 0.66rem;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.home-page__carousel-extra-title {
  font-size: 0.9rem;
  font-weight: 600;
}

.home-page__carousel-extra-description {
  color: rgb(255 255 255 / 70%);
  font-size: 0.82rem;
  line-height: 1.5;
}

.home-page__carousel-dots {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.4rem;
  margin-top: 1rem;
}

.home-page__carousel-dot {
  width: 0.55rem;
  height: 0.55rem;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgb(255 255 255 / 30%);
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
}

.home-page__carousel-dot--active {
  background: #00ffaa;
  transform: scale(1.35);
}

.home-page__carousel-cover,
.home-page__list-cover-link,
.home-page__list-cta,
.home-page__carousel-cta,
.home-page__carousel-dot {
  outline: none;
}

.home-page__carousel-cover:focus-visible,
.home-page__list-cover-link:focus-visible,
.home-page__list-cta:focus-visible,
.home-page__carousel-cta:focus-visible,
.home-page__carousel-dot:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 3px;
}

@media (max-width: 760px) {
  /* Alvos de toque maiores para as bolinhas de navegação. */
  .home-page__carousel-dots {
    gap: 0.6rem;
    margin-top: 1.15rem;
  }

  .home-page__carousel-dot {
    box-sizing: content-box;
    width: 0.8rem;
    height: 0.8rem;
    padding: 0.4rem;
    background-clip: content-box;
  }

  /* A capa no celular é mais estreita: menos padding para a ficha caber. */
  .home-page__carousel-overlay-scroll {
    padding: 1.1rem 1rem 1.4rem;
  }

  .home-page__carousel-overlay .home-page__carousel-cta {
    margin: 0 1rem 0.9rem;
  }
}

@media (min-width: 761px) {
  .home-page__carousel-stage {
    --cover-width: min(86vw, calc(78vh * 300 / 430));
    --slide-step: calc(var(--cover-width) * 0.58);
  }

  .home-page__list-item {
    grid-template-columns: auto 1fr auto;
    align-items: center;
    justify-items: stretch;
    gap: 0.9rem 1rem;
  }

  .home-page__list-cta {
    grid-column: 3;
    grid-row: 1;
    justify-self: end;
    align-self: center;
  }
}

@media (min-width: 1040px) {
  .home-page__carousel-stage {
    --cover-width: min(72vw, calc(84vh * 300 / 430));
    --slide-step: calc(var(--cover-width) * 0.56);
  }

  .home-page__carousel-overlay-scroll {
    padding: 1.9rem 1.7rem 1.5rem;
  }

  .home-page__carousel-overlay .home-page__carousel-cta {
    margin: 0 1.7rem 1.3rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-page__list-cta,
  .home-page__carousel-cta,
  .home-page__carousel-dot,
  .home-page__carousel-slide,
  .home-page__carousel-cover,
  .home-page__carousel-cover-image {
    transition: none;
  }

  .home-page__carousel-dot--active {
    transform: none;
  }
}


@media (prefers-reduced-motion: reduce) {
  .home-page__image-link,
  .home-page__blood-drop {
    transition: none;
  }
  .home-page__blood-drop {
    animation: none;
  }
  .home-page__launch-badge {
    animation: none;
    transform: rotate(-10deg);
  }
}
</style>
