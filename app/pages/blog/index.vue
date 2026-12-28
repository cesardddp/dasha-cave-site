<script setup lang="ts">
import type { Book } from '#shared/types/book'
import { parseBadges } from '~~/shared/utils/badges'
import {
  BOOK_EXTRA_POST_TYPE,
  DEFAULT_POST_TYPE,
  postTypeLabel,
} from '~~/shared/utils/post-types'
import { formatPostDate } from '~/utils/markdown'
import { buildExcerpt, type PostExcerpt } from '~/utils/post-excerpt'
import { getErrorMessage } from '~~/shared/utils/error-message'
import { useBlogPosts } from '~/composables/useBlog'
import { useBookOptions } from '~/composables/useBookOptions'
import { useComposer } from '~/composables/useComposer'
import { useFilters } from '~/composables/useFilters'
import { useImageUpload } from '~/composables/useImageUpload'
import { useTypeOptions } from '~/composables/useTypeOptions'

const route = useRoute()
const router = useRouter()
const { filterType, filterBookSlug, hasFilters } = useFilters()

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
const typeOptions = useTypeOptions(allPosts)
const bookOptions = useBookOptions(books)

/** Recarrega o feed e as opções de filtro (usado após criar/editar/apagar). */
async function refreshAllPosts() {
  await Promise.all([refreshNuxtData('blog-posts'), refreshNuxtData('blog-posts-all')])
}

// Só admins veem o compositor; o endpoint também valida a permissão no servidor.
// no servidor; isto apenas evita mostrar o formulário para quem não pode usar.
const { loggedIn, user } = useUserSession()
const isAdmin = computed(() => loggedIn.value && user.value?.role === 'admin')
const composer = useComposer()
const imageUpload = useImageUpload(toRef(composer.draft, 'images'))
const { composerOpen, editingSlug } = composer
const postActionError = ref('')

function startEditingBySlug(slug: string) {
  const found = posts.value?.find(post => post.slug === slug)
    ?? allPosts.value?.find(post => post.slug === slug)
  if (found) composer.startEditing(found)
}

async function deletePost(slug: string) {
  postActionError.value = ''
  try {
    await $fetch(`/api/posts/${slug}`, { method: 'DELETE' })
    if (editingSlug.value === slug) composer.closeComposer()
    await refreshAllPosts()
  }
  catch (error) {
    postActionError.value = getErrorMessage(error, 'Não foi possível apagar o post.')
  }
}

async function handlePostSaved() {
  postActionError.value = ''
  await refreshAllPosts()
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

    <FilterBar
      v-model:filter-type="filterType"
      v-model:filter-book-slug="filterBookSlug"
      :type-options="typeOptions"
      :book-options="bookOptions"
    />

    <div id="postagens" class="blog-posts">
      <PostComposer
        v-if="isAdmin"
        :composer="composer"
        :image-upload="imageUpload"
        :type-options="typeOptions"
        :book-options="bookOptions"
        @saved="handlePostSaved"
      />
      <p v-if="postActionError" class="blog-page__error" role="alert">
        {{ postActionError }}
      </p>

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
          :class="{ 'feed__post--draft': isAdmin && post.status === 'draft' }"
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
              :editing="composerOpen && editingSlug === post.slug"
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

          <footer
            v-if="parseBadges(post.badge).length || (isAdmin && post.status === 'draft')"
            class="feed__footer"
          >
            <span class="feed__badges">
              <span
                v-if="isAdmin && post.status === 'draft'"
                class="feed__badge feed__badge--draft"
              >Não publicado</span>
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

.blog-page__error {
  color: #ff6b6b;
  font-size: 0.85rem;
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

/* Não publicado: esmaecido no feed para não se confundir com post no ar. */
.feed__post--draft {
  opacity: 0.65;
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

/* Não publicado só aparece para admin: cor de aviso para não passar por publicado. */
.feed__badge--draft {
  background: rgb(255 193 7 / 15%);
  color: #ffc107;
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
