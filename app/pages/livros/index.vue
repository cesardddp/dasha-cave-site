<script setup lang="ts">
import type { Book } from '#shared/types/book'

const { data: books, error: booksError } = await useFetch<Book[]>('/api/books', {
  key: 'home-books',
})

if (booksError.value)
  throw booksError.value

useSeoMeta({
  title: 'Dasha Cave | Escritore de mundos sombrios e romances.🗝️',
  description: 'Escritora de ficção sombria e romance, com foco em narrativas que transitam entre o horror e o belo 🏳️‍⚧️🏳️‍🌈',
  ogTitle: 'Dasha Cave',
  ogDescription: 'Ficção sombria e romances queer entre o horror e o belo.',
  ogImage: 'https://dashacave.com.br/imagens/dasha_icon.webp',
  ogImageAlt: 'Avatar ilustrado de Dasha Cave',
  ogType: 'website',
  twitterCard: 'summary_large_image',
  twitterImage: 'https://dashacave.com.br/imagens/dasha_icon.webp',
  twitterImageAlt: 'Avatar ilustrado de Dasha Cave',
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
