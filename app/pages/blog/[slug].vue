<script setup lang="ts">
import { computed } from 'vue'
import type { Book } from '#shared/types/book'
import { parseBadges } from '~~/shared/utils/badges'
import { BOOK_EXTRA_POST_TYPE, DEFAULT_POST_TYPE, postTypeLabel } from '~~/shared/utils/post-types'
import { formatPostDate, renderMarkdown } from '~/utils/markdown'

const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.slug))

const { data: post, error } = await useBlogPost(slug)

if (error.value) {
  throw createError({ statusCode: 500, statusMessage: 'Não foi possível carregar o post.' })
}

if (import.meta.server && !post.value) {
  setResponseStatus(404)
}

// Mesma chave do BlogBookCarousel: o Nuxt deduplica o fetch. Só serve para
// mostrar o nome do livro no selo de conteúdo extra.
const { data: books } = await useFetch<Book[]>('/api/books', { key: 'blog-books' })

const bookTitleBySlug = computed(() => {
  const map = new Map<string, string>()
  for (const book of books.value ?? []) map.set(book.slug, book.title)
  return map
})

const typeTag = computed(() => {
  const type = post.value?.type
  if (!type || type === DEFAULT_POST_TYPE) return ''
  const label = postTypeLabel(type)
  if (type === BOOK_EXTRA_POST_TYPE && post.value?.bookSlug) {
    const bookTitle = bookTitleBySlug.value.get(post.value.bookSlug)
    return bookTitle ? `${label} · ${bookTitle}` : label
  }
  return label
})

const contentHtml = computed(() => renderMarkdown(post.value?.content ?? null, post.value?.description))

const imageAbove = computed(() => post.value?.imagePosition === 'above')

const images = computed(() => {
  const saved = post.value?.images?.filter(Boolean) ?? []
  if (saved.length) return saved
  return post.value?.image ? [post.value.image] : []
})

const badges = computed(() => parseBadges(post.value?.badge))

// Não publicado só é acessível para admin, então o selo é só um reforço visual.
const { loggedIn, user } = useUserSession()
const isDraft = computed(() =>
  Boolean(loggedIn.value && user.value?.role === 'admin' && post.value?.status === 'draft'),
)

const postUrl = computed(() => absoluteUrl(`/blog/${encodeURIComponent(slug.value)}`))

const seoTitle = computed(() =>
  post.value ? `${post.value.title} | Dasha Cave` : 'Post não encontrado | Dasha Cave',
)

const seoDescription = computed(() =>
  post.value?.description?.trim()
  || post.value?.content?.replace(/\s+/g, ' ').trim().slice(0, 160)
  || 'Textos de Dasha Cave sobre mundos sombrios e romances.',
)

useSeoMeta({
  title: () => seoTitle.value,
  description: () => seoDescription.value,
  ogType: 'article',
  ogTitle: () => seoTitle.value,
  ogDescription: () => seoDescription.value,
  ogUrl: () => postUrl.value,
  twitterCard: 'summary_large_image',
})

defineOgImage('OgCard.takumi', {
  title: () => post.value?.title ?? 'Dasha Cave',
  subtitle: () => post.value?.description || 'Escritore de mundos sombrios e romances.',
}, {
  alt: 'Dasha Cave — escritore de mundos sombrios e romances',
})

useHead({
  link: [{ rel: 'canonical', href: postUrl }],
})

// Volta para o feed; só cai no /blog quando não há histórico interno
// (acesso direto por URL ou link aberto em nova aba).
function goBack() {
  if (import.meta.client) {
    const previous = router.options.history.state.back
    if (typeof previous === 'string' && previous && previous !== route.fullPath) {
      router.back()
      return
    }
  }
  navigateTo('/blog')
}
</script>

<template>
  <main v-if="post" class="post-page">
    <button type="button" class="post-page__back" @click="goBack">
      ← Voltar
    </button>

    <article class="post">
      <header class="post__header">
        <time class="post__date" :datetime="post.publishedAt">{{ formatPostDate(post.publishedAt) }}</time>
        <h1 class="post__title">{{ post.title }}</h1>
        <span v-if="typeTag" class="post__type">{{ typeTag }}</span>
      </header>

      <PostMedia
        v-if="imageAbove"
        img-class="post__image"
        :images="images"
        :alt="post.title"
      />

      <p v-if="post.description?.trim()" class="post__description">{{ post.description }}</p>

      <div class="post__content" v-html="contentHtml" />

      <PostMedia
        v-if="!imageAbove"
        img-class="post__image"
        :images="images"
        :alt="post.title"
      />

      <footer class="post__footer">
        <NuxtLink class="post__signature" to="/sobre" aria-label="Sobre Dasha Cave">
          <span class="post__author-name">— {{ post.author.name }}</span>
          <NuxtImg
            class="post__avatar"
            :src="post.author.name === 'Dasha' || !post.author.avatar ? '/imagens/dasha_icon.webp' : post.author.avatar"
            :alt="`Avatar de ${post.author.name}`"
            width="36"
            height="36"
            loading="lazy"
          />
        </NuxtLink>

        <span v-if="isDraft || badges.length" class="post__badges">
          <span v-if="isDraft" class="post__badge post__badge--draft">Não publicado</span>
          <span v-for="badge in badges" :key="badge" class="post__badge">{{ badge }}</span>
        </span>
      </footer>
    </article>

    <BlogComments :post-slug="slug" />
  </main>

  <main v-else class="post-page post-page--missing">
    <button type="button" class="post-page__back" @click="goBack">
      ← Voltar
    </button>
    <h1>Post não encontrado</h1>
    <p>Este texto pode ter sido removido ou o endereço está incorreto.</p>
    <NuxtLink class="post-page__link" to="/blog">Ver todos os posts</NuxtLink>
  </main>
</template>

<style scoped>
.post-page {
  box-sizing: border-box;
  width: min(100%, 680px);
  margin: 0 auto;
  padding: 2.5rem 1rem 4rem;
  color: #fff;
}

.post-page__back {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  margin: 0 0 1.25rem;
  padding: 0;
  border: 0;
  background: none;
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.post-page__back:hover {
  color: #00ffaa;
  text-decoration: underline;
  text-underline-offset: 0.25rem;
}

.post-page--missing {
  text-align: center;
}

.post-page--missing h1 {
  margin: 0 0 0.75rem;
  font-size: 1.5rem;
}

.post-page--missing p {
  margin: 0 0 1.25rem;
  color: rgb(255 255 255 / 70%);
}

.post-page__link {
  color: #00ffaa;
  font-weight: 700;
}

.post {
  border: 1px solid rgb(255 255 255 / 10%);
  border-radius: 14px;
  background: rgb(6 9 8);
  padding: 1.5rem 1.25rem 1rem;
}

.post__header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.3rem;
  margin-bottom: 1rem;
}

.post__date {
  font-size: 0.8rem;
  color: rgb(255 255 255 / 60%);
}

.post__title {
  margin: 0;
  font-size: 1.6rem;
  line-height: 1.3;
  text-align: center;
}

.post__type {
  align-self: center;
  padding: 0.15rem 0.55rem;
  border: 1px solid rgb(200 16 46 / 55%);
  border-radius: 999px;
  color: rgb(255 255 255 / 70%);
  font-size: 0.6rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.post__description {
  margin: 0 0 1rem;
  color: rgb(255 255 255 / 75%);
  line-height: 1.6;
}

.post__content {
  line-height: 1.7;
  overflow-wrap: break-word;
}

.post__content :deep(h2) {
  margin: 1.5rem 0 0.6rem;
  font-size: 1.3rem;
}

.post__content :deep(h3) {
  margin: 1.25rem 0 0.5rem;
  font-size: 1.1rem;
}

.post__content :deep(p) {
  margin: 0 0 1rem;
}

.post__content :deep(ul),
.post__content :deep(ol) {
  margin: 0 0 1rem 1.25rem;
  padding-left: 1rem;
}

.post__content :deep(li) {
  margin-bottom: 0.35rem;
}

.post__content :deep(blockquote) {
  margin: 1.25rem 0;
  padding: 0.75rem 1rem;
  border-left: 3px solid #c8102e;
  background: rgb(255 255 255 / 5%);
  font-style: italic;
}

.post__content :deep(a) {
  color: #00ffaa;
}

.post__content :deep(img) {
  max-width: 100%;
  height: auto;
  border-radius: 10px;
}

.post__image {
  border-radius: 10px;
  margin: 0.75rem 0;
}

.post__footer {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-top: 1.5rem;
  padding-top: 0.85rem;
  border-top: 1px solid rgb(255 255 255 / 8%);
}

.post__signature {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.6rem;
  color: inherit;
  text-decoration: none;
  transition: opacity 160ms ease;
}

.post__signature:hover {
  opacity: 0.85;
}

.post__signature:focus-visible {
  outline: 2px solid #00ffaa;
  outline-offset: 4px;
  border-radius: 6px;
}

.post__avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.post__author-name {
  font-size: 0.95rem;
  font-weight: 700;
  color: rgb(255 255 255 / 80%);
}

.post__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.post__badge {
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
.post__badge--draft {
  background: rgb(255 193 7 / 15%);
  color: #ffc107;
}
</style>
