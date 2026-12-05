import { getAmazonBookCoverRefreshStatus } from '../../utils/amazon-book-cover-refresh'
import { requireAdminSession } from '../../utils/user-roles'

export default defineEventHandler(async (event) => {
  await requireAdminSession(event)
  setHeader(event, 'Cache-Control', 'no-store')
  return {
    ok: true,
    ...getAmazonBookCoverRefreshStatus(),
  }
})
