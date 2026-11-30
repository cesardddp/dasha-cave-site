import { findBook, moveBook } from '../../../utils/books-db'
import { requireAdminSession } from '../../../utils/user-roles'

export default defineEventHandler(async (event) => {
  await requireAdminSession(event)
  const slug = getRouterParam(event, 'slug') ?? ''
  if (!findBook(slug)) {
    throw createError({ statusCode: 404, message: 'Livro não encontrado' })
  }

  const body = await readBody(event) as { direction?: unknown } | null
  const direction = body?.direction
  if (direction !== 'up' && direction !== 'down') {
    throw createError({ statusCode: 422, message: 'Informe a direção: "up" ou "down"' })
  }

  return moveBook(slug, direction) ?? []
})
