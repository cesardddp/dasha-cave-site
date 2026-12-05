/**
 * Conteúdo extra de um livro. Pode apontar para um post do blog (`kind: 'post'`,
 * com `postSlug`) ou para um link externo (`kind: 'link'`, com `url`).
 */
export interface BookExtra {
  kind: 'post' | 'link'
  title: string
  description: string
  postSlug: string | null
  url: string | null
}

export interface Book {
  slug: string
  title: string
  subtitle: string
  amazonUrl: string
  image: string
  imageAlt: string
  themes: string[]
  synopsis: string[]
  ageRating: string
  details: string[]
  extras: BookExtra[]
  accent: string
  secondaryAccent: string
  // Cor do brilho ao redor da capa. Vazio significa "usar `accent`.
  glowAccent?: string
}
