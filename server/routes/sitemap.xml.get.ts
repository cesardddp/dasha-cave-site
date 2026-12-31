import { SITE_URL } from '#shared/utils/site'
import { useDatabase } from '../utils/db'
import { listBooks } from '../utils/books-db'
import { selectPosts } from '../utils/posts'

const siteUrl = SITE_URL
const xmlEscapes: Record<string, string> = {
  '<': '&lt;',
  '>': '&gt;',
  '&': '&amp;',
  '\'': '&apos;',
  '"': '&quot;',
}

function escapeXml(value: string) {
  return value.replace(/[<>&'"]/g, character => xmlEscapes[character])
}

export default defineEventHandler(async (event) => {
  const db = await useDatabase()
  const posts = await selectPosts(db)

  const paths = [
    '/blog',
    '/livros',
    '/sobre',
    ...listBooks().map(book => `/livros/${encodeURIComponent(book.slug)}`),
    ...posts.map(post => `/blog/${encodeURIComponent(post.slug)}`),
  ]

  const urls = paths
    .map(path => `<url><loc>${escapeXml(`${siteUrl}${path}`)}</loc></url>`)
    .join('')

  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')

  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`
})
