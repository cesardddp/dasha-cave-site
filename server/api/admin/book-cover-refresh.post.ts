import { startAmazonBookCoverRefresh } from '../../utils/amazon-book-cover-refresh'
import { requireAdminSession } from '../../utils/user-roles'

export default defineEventHandler(async (event) => {
  await requireAdminSession(event)

  const body: unknown = await readBody(event)
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof (body as Record<string, unknown>).force !== 'boolean') {
    throw createError({
      statusCode: 400,
      message: 'Envie { "force": false } para retomar pendências ou { "force": true } para refazer todas as capas elegíveis',
    })
  }

  const result = startAmazonBookCoverRefresh((body as { force: boolean }).force)
  if (result.started || result.status === 'already_running') {
    setResponseStatus(event, 202)
  }
  setHeader(event, 'Cache-Control', 'no-store')
  return {
    ok: true,
    ...result,
  }
})
