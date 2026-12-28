/**
 * O tipo do post é texto livre, guardado como slug (ver `normalizePostInput`),
 * para o filtro do blog (`?tipo=...`) ser previsível na URL.
 */
export const DEFAULT_POST_TYPE = 'post'

/**
 * Tipo combinado entre o blog e a página do livro: é o que permite filtrar os
 * conteúdos extras de um livro específico (`?tipo=...&filtro-livro=...`).
 */
export const BOOK_EXTRA_POST_TYPE = 'conteudo-extra-de-livro'

const TYPE_LABELS: Record<string, string> = {
  [DEFAULT_POST_TYPE]: 'Post',
  [BOOK_EXTRA_POST_TYPE]: 'Conteúdo extra de livro',
}

/** Rótulo legível de um tipo; tipos novos caem no slug sem hífens. */
export function postTypeLabel(type: string) {
  const slug = type.trim()
  if (!slug) return TYPE_LABELS[DEFAULT_POST_TYPE]!
  const known = TYPE_LABELS[slug]
  if (known) return known

  const words = slug.replace(/-+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Link para o post dentro do blog, com o filtro de conteúdo extra já aplicado. */
export function bookExtraPostLink(postSlug: string, bookSlug: string) {
  const params = new URLSearchParams({
    tipo: BOOK_EXTRA_POST_TYPE,
    'filtro-livro': bookSlug,
  })
  return `/blog?${params.toString()}#post-${postSlug}`
}

/**
 * Visibilidade do post. `draft` existe só para o admin, que pode continuar
 * editando e publicando depois; `published` aparece no feed público.
 */
export const POST_STATUSES = ['draft', 'published'] as const
export type PostStatus = typeof POST_STATUSES[number]

export const DEFAULT_POST_STATUS: PostStatus = 'published'

export const POST_STATUS_LABELS: Record<PostStatus, string> = {
  draft: 'Não publicado',
  published: 'Publicado',
}

/** Aceita apenas os status conhecidos; qualquer outra coisa cai no padrão. */
export function normalizePostStatus(value: unknown): PostStatus {
  const status = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return POST_STATUSES.includes(status as PostStatus)
    ? status as PostStatus
    : DEFAULT_POST_STATUS
}

/**
 * Posição da imagem em relação ao texto do post. Fica no banco para o autor
 * escolher entre abrir o post com a imagem ou fechá-lo com ela.
 */
export const POST_IMAGE_POSITIONS = ['above', 'below'] as const
export type PostImagePosition = typeof POST_IMAGE_POSITIONS[number]

export const DEFAULT_POST_IMAGE_POSITION: PostImagePosition = 'below'

export const POST_IMAGE_POSITION_LABELS: Record<PostImagePosition, string> = {
  above: 'Acima do texto',
  below: 'Abaixo do texto',
}

/** Aceita apenas as posições conhecidas; qualquer outra coisa cai no padrão. */
export function normalizePostImagePosition(value: unknown): PostImagePosition {
  const position = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return POST_IMAGE_POSITIONS.includes(position as PostImagePosition)
    ? position as PostImagePosition
    : DEFAULT_POST_IMAGE_POSITION
}
