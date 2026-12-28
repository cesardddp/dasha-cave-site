import { eq } from 'drizzle-orm'
import { posts } from '../database/schema'
import { normalizePostImagePosition, normalizePostStatus, type PostImagePosition, type PostStatus } from '~~/shared/utils/post-types'

type Database = Awaited<ReturnType<typeof useDatabase>>

export interface PostInput {
  title: string
  description: string
  content: string
  image: string | null
  images: string[]
  badge: string | null
  type: string
  bookSlug: string | null
  imagePosition: PostImagePosition
  status: PostStatus
}

// Mesmo caminho aceito pelas imagens de livro: uploads do bucket ou arquivos
// estáticos já versionados no repositório.
const IMAGE_PATH = /^\/(?:imagens|api\/(?:posts|books)\/images)\/[a-zA-Z0-9._/-]+$/
const MAX_POST_IMAGES = 8

export function slugifyPostTitle(title: string) {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

function optionalString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/**
 * Normaliza a lista de imagens do carrossel: aceita apenas caminhos internos
 * (`/imagens/...` ou uploads), remove repetidos e limita a 8 imagens.
 */
export function normalizePostImages(value: unknown): string[] {
  const raw = Array.isArray(value)
    ? value
    : typeof value === 'string' && value.trim()
      ? [value]
      : []

  const images: string[] = []
  for (const entry of raw) {
    const path = optionalString(entry)
    if (!path) continue
    if (!IMAGE_PATH.test(path) || path.includes('..') || path.includes('//') || path.includes('\\')) {
      throw createError({ statusCode: 400, message: `Imagem inválida: ${path}` })
    }
    if (!images.includes(path)) images.push(path)
  }

  if (images.length > MAX_POST_IMAGES) {
    throw createError({ statusCode: 400, message: `Envie no máximo ${MAX_POST_IMAGES} imagens por post` })
  }

  return images
}

/**
 * Valida o corpo enviado pelo compositor. Título e conteúdo são obrigatórios;
 * descrição é opcional (vira string vazia) e imagem e badge viram `null`
 * quando vazios.
 */
export function normalizePostInput(value: unknown): PostInput {
  const body = (value ?? {}) as Record<string, unknown>

  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const description = typeof body.description === 'string' ? body.description.trim() : ''
  const content = typeof body.content === 'string' ? body.content.trim() : ''

  if (!title || !content) {
    throw createError({
      statusCode: 400,
      message: 'Título e conteúdo são obrigatórios',
    })
  }

  const images = normalizePostImages(body.images)
  const legacyImage = optionalString(body.image)
  if (legacyImage && !images.includes(legacyImage)) images.unshift(legacyImage)

  // O tipo é livre, mas guardado como slug para o filtro (`?tipo=...`) ser
  // previsível; posts sem tipo ficam em "post".
  const type = slugifyPostTitle(typeof body.type === 'string' ? body.type : '') || 'post'
  const rawBookSlug = optionalString(body.bookSlug)
  const bookSlug = rawBookSlug ? slugifyPostTitle(rawBookSlug) : null

  return {
    title,
    description,
    content,
    image: images[0] ?? null,
    images,
    badge: optionalString(body.badge),
    type,
    bookSlug,
    imagePosition: normalizePostImagePosition(body.imagePosition),
    status: normalizePostStatus(body.status),
  }
}

export async function postSlugTaken(db: Database, slug: string) {
  const rows = await db.select({ id: posts.id }).from(posts).where(eq(posts.slug, slug)).limit(1)
  return rows.length > 0
}

/**
 * Gera um slug livre a partir do título, sufixando `-2`, `-3`… quando o
 * endereço já está em uso (mesmo comportamento desde a criação de posts).
 */
export async function uniquePostSlug(db: Database, title: string) {
  const base = slugifyPostTitle(title) || 'post'

  let slug = base
  let attempt = 1

  while (await postSlugTaken(db, slug)) {
    attempt += 1
    slug = `${base}-${attempt}`
  }

  return slug
}
