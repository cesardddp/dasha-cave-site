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
  accent: string
  secondaryAccent: string
  // Cor do brilho ao redor da capa. Vazio significa "usar `accent`.
  glowAccent?: string
}
