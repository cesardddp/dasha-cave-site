import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, describe, expect, it } from 'vitest'
import { fetch, setup } from '@nuxt/test-utils/e2e'

const databaseDir = mkdtempSync(join(tmpdir(), 'dasha-sitemap-'))
const databasePath = join(databaseDir, 'blog.sqlite')
const booksDatabasePath = join(databaseDir, 'books.sqlite')

await setup({
  server: true,
  setupTimeout: 120_000,
  env: {
    NUXT_DATABASE_PATH: databasePath,
    NUXT_BOOKS_DATABASE_PATH: booksDatabasePath,
    NUXT_APP_SECRET: 'teste-de-integracao-do-sitemap-1234567890',
    NUXT_ADMIN_USER_IDS: '',
    NUXT_SMTP_HOST: '',
    SEED_PASSWORD: 'senha-forte-de-teste',
  },
})

afterAll(() => {
  rmSync(databaseDir, { recursive: true, force: true })
})

describe('sitemap do blog', () => {
  it('inclui posts publicados e omite rascunhos', async () => {
    const initialResponse = await fetch('/sitemap.xml')
    expect(initialResponse.status).toBe(200)
    await initialResponse.text()

    const db = new DatabaseSync(databasePath)
    try {
      const author = db.prepare('select id from users limit 1').get() as { id: number }
      const insert = db.prepare(`
        insert into posts (slug, title, description, content, status, published_at, author_id)
        values (?, ?, ?, ?, ?, ?, ?)
      `)
      insert.run('post-publicado-sitemap', 'Publicado', '', '', 'published', new Date().toISOString(), author.id)
      insert.run('rascunho-sitemap', 'Rascunho', '', '', 'draft', new Date().toISOString(), author.id)
    }
    finally {
      db.close()
    }

    const response = await fetch('/sitemap.xml')
    const xml = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('application/xml')
    expect(xml).toContain('/blog/post-publicado-sitemap')
    expect(xml).not.toContain('/blog/rascunho-sitemap')
  })
})
