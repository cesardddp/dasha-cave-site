<script setup lang="ts">
import type { Book } from '#shared/types/book'
import { parseBadges } from '~~/shared/utils/badges'
import {
  BOOK_EXTRA_POST_TYPE,
  DEFAULT_POST_IMAGE_POSITION,
  DEFAULT_POST_TYPE,
  POST_IMAGE_POSITIONS,
  POST_IMAGE_POSITION_LABELS,
  normalizePostImagePosition,
  postTypeLabel,
  type PostImagePosition,
} from '~~/shared/utils/post-types'
import { formatPostDate } from '~/utils/markdown'
import { buildExcerpt, type PostExcerpt } from '~/utils/post-excerpt'

const route = useRoute()
const router = useRouter()

// Filtros do topo: tipo do post (?tipo=) e livro (?filtro-livro=). Moram na URL
// para o link de "conteúdo extra" de um livro abrir o blog já filtrado.
// (?livro= pertence ao carrossel de livros, por isso o nome diferente.)
const filterType = ref('')
const filterBookSlug = ref('')

function readFiltersFromQuery() {
  const tipo = route.query.tipo
  const livro = route.query['filtro-livro']
  const nextType = typeof tipo === 'string' ? tipo : ''
  const nextBook = typeof livro === 'string' ? livro : ''

  if (filterType.value !== nextType) filterType.value = nextType
  if (filterBookSlug.value !== nextBook) filterBookSlug.value = nextBook
}

readFiltersFromQuery()

// Consome via GraphQL (useBlogPosts → /api/graphql). A listagem é um feed
// estilo rede social: cada post é um bloco vertical com data e título no topo,
// um trecho do conteúdo em Markdown e a assinatura do autor ao fim do corpo.
// O texto completo (e a rota dedicada) fica em /blog/<slug>.
const { data: posts, status, error: postsError, refresh: refreshPosts } = await useBlogPosts(() => ({
  type: filterType.value,
  bookSlug: filterBookSlug.value,
}))

// Lista sem filtro: alimenta as opções do topo e as sugestões do compositor.
// Chave própria para não colidir com o feed filtrado.
const { data: allPosts } = await useBlogPosts({}, 'blog-posts-all')

// Mesma chave usada pelo BlogBookCarousel: o Nuxt deduplica o fetch.
const { data: books } = await useFetch<Book[]>('/api/books', { key: 'blog-books' })

const typeOptions = computed(() => {
  const seen = new Set<string>()
  for (const post of allPosts.value ?? []) {
    if (post.type) seen.add(post.type)
  }
  // O tipo de conteúdo extra aparece sempre, mesmo sem nenhum post dele ainda.
  seen.add(BOOK_EXTRA_POST_TYPE)
  return [...seen].map(type => ({ value: type, label: postTypeLabel(type) }))
})

const bookOptions = computed(() =>
  (books.value ?? []).map(book => ({ value: book.slug, label: book.title })),
)

// Qualquer post pode estar associado a um livro, então o seletor de livro
// fica sempre disponível (quando existem livros cadastrados).
const showBookFilter = computed(() => bookOptions.value.length > 0)

const imagePositionOptions = POST_IMAGE_POSITIONS.map(position => ({
  value: position,
  label: POST_IMAGE_POSITION_LABELS[position],
}))

// USelect não aceita item com value '' (reka-ui lança erro), então o "nenhum
// livro" usa um sentinela mapeado para string vazia no rascunho.
const NO_BOOK = 'none'
const bookSelectItems = computed(() => [
  { value: NO_BOOK, label: 'Nenhum' },
  ...bookOptions.value,
])
const bookSelectValue = computed({
  get: () => draft.bookSlug || NO_BOOK,
  set: (value: string) => {
    draft.bookSlug = value === NO_BOOK ? '' : value
  },
})

function selectType(type: string) {
  filterType.value = filterType.value === type ? '' : type
}

// Os tipos ficam em uma única linha com rolagem horizontal: as setas laterais
// avançam a faixa sem quebrar o layout em várias linhas. Elas só aparecem
// quando existe conteúdo escondido e desativam no fim de cada lado.
const typesTrackRef = ref<HTMLElement | null>(null)
const typesScroll = reactive({ overflow: false, canLeft: false, canRight: false })

function updateTypesScroll() {
  const track = typesTrackRef.value
  if (!track) {
    typesScroll.overflow = false
    typesScroll.canLeft = false
    typesScroll.canRight = false
    return
  }

  const maxScroll = track.scrollWidth - track.clientWidth
  typesScroll.overflow = maxScroll > 1
  typesScroll.canLeft = typesScroll.overflow && track.scrollLeft > 1
  typesScroll.canRight = typesScroll.overflow && track.scrollLeft < maxScroll - 1
}

function scrollTypes(direction: -1 | 1) {
  const track = typesTrackRef.value
  if (!track) return
  track.scrollBy({ left: direction * track.clientWidth * 0.6, behavior: 'smooth' })
}

let typesResizeObserver: ResizeObserver | null = null
let typesUpdateTimer: ReturnType<typeof setTimeout> | null = null

// O evento de resize dispara antes do navegador recalcular o layout, então a
// medição precisa esperar o próximo tick para enxergar a largura nova.
function scheduleTypesScrollUpdate() {
  if (typesUpdateTimer !== null) clearTimeout(typesUpdateTimer)
  typesUpdateTimer = setTimeout(() => {
    typesUpdateTimer = null
    updateTypesScroll()
  }, 16)
}

onMounted(() => {
  updateTypesScroll()
  window.addEventListener('resize', scheduleTypesScrollUpdate)

  if (typesTrackRef.value && typeof ResizeObserver !== 'undefined') {
    typesResizeObserver = new ResizeObserver(scheduleTypesScrollUpdate)
    typesResizeObserver.observe(typesTrackRef.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', scheduleTypesScrollUpdate)
  if (typesUpdateTimer !== null) {
    clearTimeout(typesUpdateTimer)
    typesUpdateTimer = null
  }
  typesResizeObserver?.disconnect()
  typesResizeObserver = null
})

// A quantidade de tipos muda quando os posts chegam ou são criados.
watch(() => typeOptions.value.length, () => nextTick(updateTypesScroll))

function syncFiltersToQuery() {
  const query = { ...route.query }
  if (filterType.value) query.tipo = filterType.value
  else delete query.tipo
  if (filterBookSlug.value) query['filtro-livro'] = filterBookSlug.value
  else delete query['filtro-livro']

  if (query.tipo === route.query.tipo && query['filtro-livro'] === route.query['filtro-livro']) return
  router.replace({ query })
}

// Voltar/avançar do navegador e links externos atualizam os campos locais.
watch(() => [route.query.tipo, route.query['filtro-livro']], readFiltersFromQuery)
watch([filterType, filterBookSlug], syncFiltersToQuery)

const hasFilters = computed(() => Boolean(filterType.value || filterBookSlug.value))

/** Recarrega o feed e as opções de filtro (usado após criar/editar/apagar). */
async function refreshAllPosts() {
  await Promise.all([refreshNuxtData('blog-posts'), refreshNuxtData('blog-posts-all')])
}

// Compositor inline: só admin cria posts. O endpoint já rejeita não-admin
// no servidor; isto apenas evita mostrar o formulário para quem não pode usar.
const { loggedIn, user } = useUserSession()
const isAdmin = computed(() => loggedIn.value && user.value?.role === 'admin')

const draft = reactive({
  title: '',
  description: '',
  content: '',
  badge: '',
  type: '',
  bookSlug: '',
  imagePosition: DEFAULT_POST_IMAGE_POSITION as PostImagePosition,
  images: [] as string[],
})
// Prévia dos badges: o campo guarda tudo junto, separado por espaço.
const draftBadges = computed(() => parseBadges(draft.badge))
const submitting = ref(false)
const composerError = ref('')
const editingSlug = ref<string | null>(null)
const composerOpen = ref(false)
const showAdvanced = ref(false)

// Imagens do post: upload próprio ou reaproveitamento do bucket, igual ao
// editor de livros. A lista vira carrossel na leitura quando tem 2+ imagens.
const MAX_POST_IMAGES = 8

interface PostImageAsset {
  filename: string
  url: string
}

const imageAssets = ref<PostImageAsset[]>([])
const imageBucketOpen = ref(false)
const bucketLoading = ref(false)
const uploadingImage = ref(false)
const imageError = ref('')
const imageUrlDraft = ref('')

function addDraftImage(url: string) {
  if (!url || draft.images.includes(url)) return
  if (draft.images.length >= MAX_POST_IMAGES) {
    imageError.value = `Envie no máximo ${MAX_POST_IMAGES} imagens por post.`
    return
  }
  draft.images.push(url)
}

function removeDraftImage(index: number) {
  draft.images.splice(index, 1)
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

// No bucket, clicar alterna a imagem na lista (dá para montar o carrossel).
function togglePostImage(image: PostImageAsset) {
  imageError.value = ''
  const index = draft.images.indexOf(image.url)
  if (index >= 0) removeDraftImage(index)
  else addDraftImage(image.url)
}

function validateComposer(state: Partial<typeof draft>) {
  const errors: { name: string, message: string }[] = []
  if (!state.title?.trim()) errors.push({ name: 'title', message: 'Informe um título.' })
  else if (state.title.trim().length > 160) errors.push({ name: 'title', message: 'Use no máximo 160 caracteres.' })
  if (!state.content?.trim()) errors.push({ name: 'content', message: 'Escreva o conteúdo do post.' })
  if (state.description && state.description.length > 300) errors.push({ name: 'description', message: 'Use no máximo 300 caracteres.' })
  if ((state.images?.length ?? 0) > MAX_POST_IMAGES) errors.push({ name: 'images', message: `Use no máximo ${MAX_POST_IMAGES} imagens.` })
  return errors
}

function openComposer() {
  composerError.value = ''
  composerOpen.value = true
}

function closeComposer() {
  composerOpen.value = false
}

// Fechar o modal por qualquer caminho (botão, X, Esc, clique fora) precisa
// limpar o rascunho e o slug em edição, senão o post continua "em edição".
watch(composerOpen, (open) => {
  if (open) return
  showAdvanced.value = false
  resetDraft()
})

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
  imageUrlDraft.value = ''
  editingSlug.value = null
  composerError.value = ''
}

async function submitPost() {
  submitting.value = true
  composerError.value = ''

  const editing = editingSlug.value
  const body = {
    title: draft.title.trim(),
    description: draft.description.trim(),
    content: draft.content.trim(),
    badge: draft.badge.trim() || undefined,
    images: draft.images,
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
    await refreshAllPosts()
  }
  catch (error) {
    composerError.value = getErrorMessage(error, editing
      ? 'Não foi possível salvar as alterações.'
      : 'Não foi possível publicar o post.')
  }
  finally {
    submitting.value = false
  }
}

function startEditing(post: {
  slug: string
  title: string
  description: string
  content: string | null
  badge: string | null
  image: string | null
  images?: string[]
  type?: string
  bookSlug?: string | null
  imagePosition?: string | null
}) {
  const images = post.images?.length ? [...post.images] : post.image ? [post.image] : []
  Object.assign(draft, {
    title: post.title,
    description: post.description,
    content: post.content ?? '',
    badge: post.badge ?? '',
    type: post.type ?? '',
    bookSlug: post.bookSlug ?? '',
    imagePosition: normalizePostImagePosition(post.imagePosition),
    images,
  })
  editingSlug.value = post.slug
  composerError.value = ''
  composerOpen.value = true
}

function startEditingBySlug(slug: string) {
  const found = posts.value?.find(post => post.slug === slug)
    ?? allPosts.value?.find(post => post.slug === slug)
  if (found) startEditing(found)
}

async function deletePost(slug: string) {
  composerError.value = ''
  try {
    await $fetch(`/api/posts/${slug}`, { method: 'DELETE' })
    if (editingSlug.value === slug) resetDraft()
    await refreshAllPosts()
  }
  catch (error) {
    composerError.value = getErrorMessage(error, 'Não foi possível apagar o post.')
  }
}

// Permite editar a partir de /blog?editar=slug: o compositor abre preenchido
// com o post e o parâmetro é limpo da URL (os filtros permanecem).
async function consumeEditQuery() {
  const target = route.query.editar
  if (typeof target !== 'string' || !isAdmin.value) return

  startEditingBySlug(target)
  const query = { ...route.query }
  delete query.editar
  await router.replace({ query })
}

onMounted(consumeEditQuery)
watch(() => route.query.editar, consumeEditQuery)

// Links de conteúdo extra de livro chegam com #post-<slug>: rola até o post
// depois que o feed filtrado renderizou.
onMounted(async () => {
  await nextTick()
  const hash = route.hash
  if (!hash.startsWith('#post-')) return
  document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
})

// `images` é a fonte principal; posts antigos só têm `image`.
function postImages(post: { image: string | null, images?: string[] }) {
  const images = post.images?.filter(Boolean) ?? []
  if (images.length) return images
  return post.image ? [post.image] : []
}

const bookTitleBySlug = computed(() => {
  const map = new Map<string, string>()
  for (const book of books.value ?? []) map.set(book.slug, book.title)
  return map
})

function postTypeTag(post: { type?: string, bookSlug?: string | null }) {
  if (!post.type || post.type === DEFAULT_POST_TYPE) return ''
  const label = postTypeLabel(post.type)
  if (post.type === BOOK_EXTRA_POST_TYPE && post.bookSlug) {
    const bookTitle = bookTitleBySlug.value.get(post.bookSlug)
    return bookTitle ? `${label} · ${bookTitle}` : label
  }
  return label
}

// Trecho do post exibido no feed; o texto completo fica em /blog/<slug>.
const excerpts = computed(() => {
  const map = new Map<string, PostExcerpt>()
  for (const post of posts.value ?? []) map.set(post.slug, buildExcerpt(post.content, post.description))
  return map
})

function excerptOf(post: { slug: string, content: string | null, description: string | null }): PostExcerpt {
  return excerpts.value.get(post.slug) ?? buildExcerpt(post.content, post.description)
}

const blogUrl = absoluteUrl('/blog')

useSeoMeta({
  title: 'Blog | Dasha Cave',
  description: 'Escritore de mundos sombrios e romances. Entre o horror, o queer e o belo. 🏳️‍⚧️🏳️‍🌈',
  ogTitle: 'Blog | Dasha Cave',
  ogDescription: 'Escritore de mundos sombrios e romances. Entre o horror, o queer e o belo. 🏳️‍⚧️🏳️‍🌈',
  ogUrl: blogUrl,
  ogType: 'website',
  twitterCard: 'summary_large_image',
})

// Gera a imagem de compartilhamento com o mesmo avatar + h1/h2 da página.
defineOgImage('OgCard.takumi', {
  title: 'Dasha Cave',
  subtitle: 'Escritore de mundos sombrios e romances.',
}, {
  alt: 'Dasha Cave — escritore de mundos sombrios e romances',
})

useHead({
  link: [{ rel: 'canonical', href: blogUrl }],
})
</script>

<template>
  <main class="blog-page">
    <SiteIdentityHeader blog-to="#postagens" />

    <BlogBookCarousel />

    <!-- Filtros do topo: tipo do post e, para conteúdo extra, o livro -->
    <nav class="blog-filters" aria-label="Filtrar posts">
      <label v-if="showBookFilter" class="blog-filters__book">
        <span>Livro</span>
        <select v-model="filterBookSlug">
          <option value="">Todos os livros</option>
          <option v-for="book in bookOptions" :key="book.value" :value="book.value">
            {{ book.label }}
          </option>
        </select>
      </label>

      <div class="blog-filters__types">
        <button
          v-if="typesScroll.overflow"
          type="button"
          class="blog-filters__arrow blog-filters__arrow--prev"
          aria-label="Tipos anteriores"
          :disabled="!typesScroll.canLeft"
          @click="scrollTypes(-1)"
        >
          ‹
        </button>

        <div
          ref="typesTrackRef"
          class="blog-filters__track"
          @scroll.passive="updateTypesScroll"
        >
          <button
            type="button"
            class="blog-filters__chip"
            :class="{ 'blog-filters__chip--active': !filterType }"
            :aria-pressed="!filterType"
            @click="filterType = ''; filterBookSlug = ''"
          >
            Todos
          </button>
          <button
            v-for="option in typeOptions"
            :key="option.value"
            type="button"
            class="blog-filters__chip"
            :class="{ 'blog-filters__chip--active': filterType === option.value }"
            :aria-pressed="filterType === option.value"
            @click="selectType(option.value)"
          >
            {{ option.label }}
          </button>
        </div>

        <button
          v-if="typesScroll.overflow"
          type="button"
          class="blog-filters__arrow blog-filters__arrow--next"
          aria-label="Próximos tipos"
          :disabled="!typesScroll.canRight"
          @click="scrollTypes(1)"
        >
          ›
        </button>
      </div>
    </nav>

    <div id="postagens" class="blog-posts">
      <div v-if="isAdmin" class="blog-posts__toolbar">
        <UButton icon="i-lucide-plus" @click="openComposer">
          Novo post
        </UButton>
      </div>

      <UModal
        v-if="isAdmin"
        v-model:open="composerOpen"
        :title="editingSlug ? 'Editar post' : 'Novo post'"
        :description="editingSlug ? 'Atualize o conteúdo e salve as alterações.' : 'Preencha o essencial e publique.'"
      >
        <template #body>
          <UForm :state="draft" :validate="validateComposer" class="composer" @submit="submitPost">
            <UFormField label="Título" name="title" required>
              <UInput v-model="draft.title" placeholder="Título do post" class="w-full" />
            </UFormField>

            <UFormField label="Conteúdo" name="content" required>
              <UTextarea
                v-model="draft.content"
                :rows="4"
                placeholder="Conteúdo em Markdown…"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Descrição curta" name="description" hint="opcional">
              <UInput
                v-model="draft.description"
                placeholder="Resumo exibido no feed"
                class="w-full"
              />
            </UFormField>

            <UCollapsible v-model:open="showAdvanced">
              <UButton
                color="neutral"
                variant="ghost"
                size="sm"
                icon="i-lucide-sliders-horizontal"
                :trailing-icon="showAdvanced ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                class="justify-start"
              >
                {{ showAdvanced ? 'Menos opções' : 'Mais opções' }}
              </UButton>

              <template #content>
                <div class="composer__advanced">
                  <UFormField label="Badges" name="badge" hint="opcional">
                    <UInput
                      v-model="draft.badge"
                      placeholder="Badges separados por espaço"
                      class="w-full"
                    />
                  </UFormField>
                  <p v-if="draftBadges.length" class="composer__badges">
                    <span v-for="badge in draftBadges" :key="badge" class="feed__badge">{{ badge }}</span>
                  </p>

                  <div class="composer__meta">
                    <UFormField label="Tipo" name="type">
                      <UInputMenu
                        v-model="draft.type"
                        mode="autocomplete"
                        :items="typeOptions"
                        placeholder="post, conteudo-extra-de-livro…"
                        class="w-full"
                      />
                    </UFormField>

                    <UFormField label="Posição da imagem" name="imagePosition">
                      <USelect
                        v-model="draft.imagePosition"
                        :items="imagePositionOptions"
                        class="w-full"
                      />
                    </UFormField>

                    <UFormField label="Livro" name="bookSlug" hint="opcional">
                      <USelect v-model="bookSelectValue" :items="bookSelectItems" class="w-full" />
                    </UFormField>
                  </div>

                  <div class="composer__image">
                    <div class="composer__image-head">
                      <span>Imagens do post ({{ draft.images.length }}/{{ MAX_POST_IMAGES }})</span>
                      <span class="composer__image-hint">Duas ou mais viram carrossel no feed.</span>
                    </div>

                    <div class="composer__image-add">
                      <UInput
                        v-model="imageUrlDraft"
                        placeholder="URL da imagem"
                        class="w-full"
                        @keyup.enter="addImageByUrl"
                      />
                      <UButton color="neutral" variant="outline" size="sm" @click="addImageByUrl">
                        Adicionar
                      </UButton>
                    </div>

                    <label class="composer__image-upload">
                      <span>Enviar imagem (JPEG, PNG ou WebP, até 5 MB)</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        :disabled="uploadingImage"
                        @change="uploadImage"
                      >
                    </label>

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

                    <ul v-if="draft.images.length" class="composer__image-list">
                      <li
                        v-for="(image, index) in draft.images"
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
                          :class="{ 'composer__image-option--active': draft.images.includes(image.url) }"
                          :aria-label="`Selecionar ${image.filename}`"
                          :aria-pressed="draft.images.includes(image.url)"
                          @click="togglePostImage(image)"
                        >
                          <img :src="image.url" :alt="image.filename" loading="lazy">
                          <span>{{ image.filename }}</span>
                        </button>
                      </div>
                    </section>
                  </div>
                </div>
              </template>
            </UCollapsible>

            <p v-if="imageError" class="composer__error">
              {{ imageError }}
            </p>

            <p v-if="composerError" class="composer__error">
              {{ composerError }}
            </p>

            <div class="composer__actions">
              <UButton type="submit" :loading="submitting">
                {{ editingSlug ? 'Salvar alterações' : 'Publicar' }}
              </UButton>
              <UButton color="neutral" variant="ghost" :disabled="submitting" @click="closeComposer">
                Cancelar
              </UButton>
            </div>
          </UForm>
        </template>
      </UModal>

      <p v-if="status === 'pending'" class="blog-page__empty">
        Carregando posts…
      </p>

      <div v-else-if="postsError" class="blog-page__empty">
        <p>Não foi possível carregar os posts agora.</p>
        <UButton color="neutral" variant="ghost" @click="refreshPosts()">
          Tentar novamente
        </UButton>
      </div>

      <p v-else-if="!posts?.length" class="blog-page__empty">
        {{ hasFilters ? 'Nenhum post com esses filtros.' : 'Nenhum post publicado ainda.' }}
      </p>

      <section v-else class="feed" aria-label="Lista de posts">
        <article
          v-for="post in posts"
          :id="`post-${post.slug}`"
          :key="post.id"
          class="feed__post"
        >
          <header class="feed__header">
            <div class="feed__heading">
              <time class="feed__date" :datetime="post.publishedAt">{{ formatPostDate(post.publishedAt) }}</time>
              <h2 class="feed__title">
                <NuxtLink class="feed__title-link" :to="`/blog/${post.slug}`">
                  {{ post.title }}
                </NuxtLink>
              </h2>
              <span v-if="postTypeTag(post)" class="feed__type">{{ postTypeTag(post) }}</span>
            </div>
            <BlogPostMenu
              v-if="isAdmin"
              :post="post"
              :editing="editingSlug === post.slug"
              @edit="startEditingBySlug"
              @delete="deletePost"
            />
          </header>

          <div class="feed__body">
            <PostMedia
              v-if="post.imagePosition === 'above'"
              img-class="feed__image"
              :images="postImages(post)"
              :alt="post.title"
              size="small"
            />

            <p v-if="post.description?.trim()" class="feed__description">{{ post.description }}</p>

            <!-- Trecho do post: o texto completo fica em /blog/<slug>. -->
            <div class="feed__content" v-html="excerptOf(post).html" />

            <NuxtLink
              v-if="excerptOf(post).truncated"
              class="feed__more"
              :to="`/blog/${post.slug}`"
            >
              Continuar lendo
            </NuxtLink>

            <PostMedia
              v-if="post.imagePosition !== 'above'"
              img-class="feed__image"
              :images="postImages(post)"
              :alt="post.title"
              size="small"
            />

            <NuxtLink class="feed__signature" to="/sobre" aria-label="Sobre Dasha Cave">
              <span class="feed__author-name">— {{ post.author.name }}</span>
              <NuxtImg
                class="feed__avatar"
                :src="post.author.name === 'Dasha' || !post.author.avatar ? '/imagens/dasha_icon.webp' : post.author.avatar"
                :alt="`Avatar de ${post.author.name}`"
                width="36"
                height="36"
                loading="lazy"
              />
            </NuxtLink>
          </div>

          <footer v-if="parseBadges(post.badge).length" class="feed__footer">
            <span class="feed__badges">
              <span
                v-for="badge in parseBadges(post.badge)"
                :key="badge"
                class="feed__badge"
              >{{ badge }}</span>
            </span>
          </footer>
        </article>
      </section>
    </div>
  </main>
</template>

<style scoped>
.blog-page {
  box-sizing: border-box;
  width: min(100%, 680px);
  margin: 0 auto;
  padding: 2.5rem 1rem 4rem;
  color: #fff;
}

.blog-page__empty {
  color: rgb(255 255 255 / 70%);
}

/* Filtros do topo: faixa de tipos e seletor de livro na mesma linha. */
.blog-filters {
  display: flex;
  flex-wrap: nowrap;
  align-items: end;
  gap: 0.6rem 1rem;
  margin-bottom: 1.75rem;
}

/* A faixa de tipos ocupa uma única linha: rola na horizontal em vez de quebrar. */
.blog-filters__types {
  display: flex;
  flex: 1 1 0;
  order: 1;
  align-items: center;
  gap: 0.35rem;
  min-width: 0;
}

.blog-filters__track {
  display: flex;
  flex: 1 1 auto;
  justify-content: safe center;
  gap: 0.35rem;
  min-width: 0;
  overflow-x: auto;
  padding: 0.15rem 0;
  scrollbar-width: none;
}

.blog-filters__track::-webkit-scrollbar {
  display: none;
}

.blog-filters__arrow {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  padding: 0;
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 50%;
  background: var(--ui-primary);
  color: rgb(255 255 255 / 75%);
  font-size: 0.9rem;
  line-height: 1;
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease;
}

.blog-filters__arrow:hover:not(:disabled),
.blog-filters__arrow:focus-visible:not(:disabled) {
  border-color: #00ffaa;
  color: #00ffaa;
  outline: none;
}

.blog-filters__arrow:disabled {
  border-color: rgb(255 255 255 / 8%);
  color: rgb(255 255 255 / 20%);
  cursor: default;
}

.blog-filters__chip {
  flex: 0 0 auto;
  padding: 0.22rem 0.6rem;
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 999px;
  background: rgb(255 255 255 / 4%);
  color: rgb(255 255 255 / 80%);
  font-size: 0.62rem;
  letter-spacing: 0.04em;
  white-space: nowrap;
  text-transform: uppercase;
  cursor: pointer;
  transition: border-color 160ms ease, background 160ms ease, color 160ms ease;
}

.blog-filters__chip:hover {
  border-color: rgb(0 255 170 / 45%);
  color: #fff;
}

.blog-filters__chip:focus-visible {
  outline: 2px solid #00ffaa;
  outline-offset: 2px;
}

.blog-filters__chip--active {
  border-color: #00ffaa;
  background: rgb(0 255 170 / 14%);
  color: #00ffaa;
}

.blog-filters__book {
  display: flex;
  order: 2;
  flex-direction: column;
  align-items: start;
  gap: 0.45rem;
  margin-left: auto;
  font-size: 0.7rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: rgb(255 255 255 / 60%);
}

@media (max-width: 768px) {
  .blog-filters {
    flex-direction: column-reverse;
  }
  .blog-filters__book {
    flex-direction: row;
    align-items: center;
  }
  .blog-filters__types{
    width: 100%;
  }
}

.blog-filters__book select {
  padding: 0.4rem 0.6rem;
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 10px;
  background: rgb(6 8 9 / 70%);
  color: #fff;
  font-size: 0.8rem;
  text-transform: none;
  letter-spacing: normal;
}

.blog-filters__book select:focus-visible {
  outline: 2px solid #00ffaa;
  outline-offset: 2px;
}

.blog-posts__toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 1rem;
}

.composer {
  display: grid;
  gap: 0.75rem;
}

.composer__advanced {
  display: grid;
  gap: 0.75rem;
  padding-top: 0.75rem;
}

.composer__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0;
}

.composer__error {
  color: #ff6b6b;
  font-size: 0.85rem;
}

.composer__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.composer__meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.65rem;
}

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

.composer__image-upload input {
  width: 100%;
  color: rgb(255 255 255 / 80%);
  font-size: 0.8rem;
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

.feed {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.feed__post {
  border: 1px solid rgb(255 255 255 / 10%);
  border-radius: 1vmax;
  background: rgb(6 9 8);
  padding: 1.25rem 1.25rem 1rem;
}

.feed__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.75rem;
}

.feed__heading {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  width: 100%;
}

/* Assinatura do autor: fecha o corpo do post, alinhada à direita. */
.feed__signature {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.6rem;
  text-align: right;
  color: inherit;
  text-decoration: none;
  transition: opacity 160ms ease;
}

.feed__signature:hover {
  opacity: 0.85;
}

.feed__signature:focus-visible {
  outline: 2px solid #00ffaa;
  outline-offset: 4px;
  border-radius: 6px;
}

.feed__avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.feed__author-name {
  font-size: 0.95rem;
  font-weight: 700;
  color: rgb(255 255 255 / 80%);
}

.feed__date {
  font-size: 0.8rem;
  color: rgb(255 255 255 / 60%);
  text-align: right;
}

.feed__type {
  align-self: flex-start;
  padding: 0.15rem 0.55rem;
  border: 1px solid rgb(200 16 46 / 55%);
  border-radius: 999px;
  color: rgb(255 255 255 / 70%);
  font-size: 0.6rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

/* Rodapé do post: badges fora do corpo. */
.feed__footer {
  margin-top: 1rem;
  padding-top: 0.85rem;
  border-top: 1px solid rgb(255 255 255 / 8%);
}

.feed__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.feed__badge {
  align-self: flex-start;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  background: rgb(0 255 170 / 12%);
  color: #00ffaa;
  font-size: 0.6rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.feed__title {
  margin: 0;
  font-size: 1.35rem;
  line-height: 1.3;
  text-align: center;
}

.feed__title-link {
  color: inherit;
  text-decoration: none;
}

.feed__title-link:hover {
  color: #00ffaa;
}

.feed__title-link:focus-visible {
  outline: 2px solid #00ffaa;
  outline-offset: 4px;
  border-radius: 6px;
}

/* Chamada para a página do post, exibida só quando o feed corta o texto. */
.feed__more {
  display: inline-block;
  margin-top: 0.25rem;
  color: #00ffaa;
  font-size: 0.85rem;
  font-weight: 700;
  text-decoration: none;
}

.feed__more:hover {
  text-decoration: underline;
}

.feed__more:focus-visible {
  outline: 2px solid #00ffaa;
  outline-offset: 4px;
  border-radius: 6px;
}

.feed__description {
  margin: 0 0 0.75rem;
  color: rgb(255 255 255 / 75%);
  line-height: 1.6;
}

.feed__content {
  line-height: 1.7;
  overflow-wrap: break-word;
}

.feed__content :deep(h2) {
  margin: 1.5rem 0 0.6rem;
  font-size: 1.3rem;
}

.feed__content :deep(h3) {
  margin: 1.25rem 0 0.5rem;
  font-size: 1.1rem;
}

.feed__content :deep(p) {
  margin: 0 0 1rem;
}

.feed__content :deep(ul),
.feed__content :deep(ol) {
  margin: 0 0 1rem 1.25rem;
  padding-left: 1rem;
}

.feed__content :deep(li) {
  margin-bottom: 0.35rem;
}

.feed__content :deep(blockquote) {
  margin: 1.25rem 0;
  padding: 0.75rem 1rem;
  border-left: 3px solid #c8102e;
  background: rgb(255 255 255 / 5%);
  font-style: italic;
}

.feed__content :deep(a) {
  color: #00ffaa;
}

.feed__content :deep(img) {
  max-width: 100%;
  height: auto;
  border-radius: 10px;
}

.feed__image {
  border-radius: 10px;
  margin: 0.75rem 0;
}
</style>
