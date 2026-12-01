<script setup lang="ts">
import type { Book } from '#shared/types/book'

const { data: books, error: booksError } = await useFetch<Book[]>('/api/books', {
  key: 'home-books',
})

if (booksError.value)
  throw booksError.value

const livrosUrl = absoluteUrl('/livros')

useSeoMeta({
  title: 'Livros | Dasha Cave',
  description: 'Catálogo de livros de Dasha Cave: mundos sombrios e romances queer, com sinopse, temas e indicação de idade 🏳️‍⚧️🏳️‍🌈',
  ogTitle: 'Livros | Dasha Cave',
  ogDescription: 'Catálogo de livros de Dasha Cave: ficção sombria e romances queer entre o horror e o belo.',
  ogUrl: livrosUrl,
  ogImage: absoluteUrl('/imagens/dasha_icon.webp'),
  ogImageAlt: 'Avatar ilustrado de Dasha Cave',
  ogType: 'website',
  twitterCard: 'summary_large_image',
  twitterImage: absoluteUrl('/imagens/dasha_icon.webp'),
  twitterImageAlt: 'Avatar ilustrado de Dasha Cave',
})

useHead({
  link: [{ rel: 'canonical', href: livrosUrl }],
})
</script>

<template>
  <main class="home-page">
    <SiteIdentityHeader />

    <div class="home-page__section">
      <HomeBookList :books="books ?? []" />
    </div>
  </main>
</template>

<style scoped>
.home-page {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  gap: 1.25rem;
  padding: 2.5rem 1rem 4rem;
  color: #fff;
  text-align: left;
}

/* O cabeçalho segue a mesma coluna de leitura da /blog… */
.home-page > .site-identity {
  width: min(100%, 680px);
  margin-inline: auto;
}

/* …enquanto a estante usa a largura toda para caber a grade de 5 colunas. */
.home-page__section {
  width: 100%;
  text-align: center;
}
</style>
