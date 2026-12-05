import { mkdirSync } from 'node:fs'
import { dirname, isAbsolute, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { initialBooks } from '../../shared/data/books'
import type { Book } from '../../shared/types/book'
import { createBooksSchema } from '../database/books-schema'

interface BookRow {
  slug: string
  title: string
  subtitle: string
  amazon_url: string
  image: string
  image_alt: string
  themes: string
  synopsis: string
  age_rating: string
  details: string
  extras: string
  accent: string
  secondary_accent: string
  glow_accent: string
}

let connection: DatabaseSync | undefined

function parseExtras(value: string | null | undefined): Book['extras'] {
  const parsed = value ? JSON.parse(value) : null
  return Array.isArray(parsed) ? parsed : []
}

function decodeBook(row: BookRow): Book {
  return {
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    amazonUrl: row.amazon_url,
    image: row.image,
    imageAlt: row.image_alt,
    themes: JSON.parse(row.themes) as string[],
    synopsis: JSON.parse(row.synopsis) as string[],
    ageRating: row.age_rating,
    details: JSON.parse(row.details) as string[],
    // Bancos criados antes da coluna existir (ou vindos de um dump antigo)
    // podem trazer `extras` nulo, então normalizamos na leitura.
    extras: parseExtras(row.extras),
    accent: row.accent,
    secondaryAccent: row.secondary_accent,
    glowAccent: row.glow_accent,
  }
}

function database() {
  if (connection) return connection

  const configured = useRuntimeConfig().booksDatabasePath
  const file = isAbsolute(configured) ? configured : resolve(process.cwd(), configured)
  mkdirSync(dirname(file), { recursive: true })
  const sqlite = new DatabaseSync(file)
  try {
    sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')
    const migratedSecondaryAccent = createBooksSchema(sqlite)

    if (migratedSecondaryAccent) {
      const updateAccent = sqlite.prepare('update books set secondary_accent = ? where slug = ?')
      initialBooks.forEach(book => updateAccent.run(book.secondaryAccent, book.slug))
    }

    // O brilho cai para a cor de destaque quando vazio, então preenchemos a
    // coluna para o banco refletir o que é exibido.
    sqlite.exec("update books set glow_accent = accent where glow_accent = ''")

    const seeded = sqlite.prepare('select value from books_meta where key = ?').get('initial_books_seeded')
    if (!seeded) {
      const insert = sqlite.prepare(`
        insert or ignore into books (
          slug, title, subtitle, amazon_url, image, image_alt,
          themes, synopsis, age_rating, details, extras, accent, secondary_accent, glow_accent, sort_order, updated_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)

      initialBooks.forEach((book, index) => {
        insert.run(
          book.slug,
          book.title,
          book.subtitle,
          book.amazonUrl,
          book.image,
          book.imageAlt,
          JSON.stringify(book.themes),
          JSON.stringify(book.synopsis),
          book.ageRating,
          JSON.stringify(book.details),
          JSON.stringify(book.extras ?? []),
          book.accent,
          book.secondaryAccent,
          book.glowAccent ?? '',
          index,
          new Date().toISOString(),
        )
      })

      sqlite.prepare('insert into books_meta (key, value) values (?, ?)').run('initial_books_seeded', 'true')
    }
  }
  catch (cause) {
    sqlite.close()
    throw cause
  }

  connection = sqlite
  return sqlite
}

const selectFields = `
  slug, title, subtitle, amazon_url, image, image_alt,
  themes, synopsis, age_rating, details, extras, accent, secondary_accent, glow_accent
`

export function listBooks() {
  const rows = database()
    .prepare(`select ${selectFields} from books order by sort_order, title collate nocase`)
    .all() as unknown as BookRow[]

  return rows.map(decodeBook)
}

export function findBook(slug: string) {
  const row = database()
    .prepare(`select ${selectFields} from books where slug = ?`)
    .get(slug) as unknown as BookRow | undefined

  return row ? decodeBook(row) : null
}

export function createBook(book: Book) {
  const sqlite = database()

  const sortOrder = Number(
    sqlite.prepare('select coalesce(max(sort_order), -1) + 1 as next from books').get()?.next ?? 0,
  )

  sqlite.prepare(`
    insert into books (
      slug, title, subtitle, amazon_url, image, image_alt,
      themes, synopsis, age_rating, details, extras, accent, secondary_accent, glow_accent, sort_order, updated_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    book.slug,
    book.title,
    book.subtitle,
    book.amazonUrl,
    book.image,
    book.imageAlt,
    JSON.stringify(book.themes),
    JSON.stringify(book.synopsis),
    book.ageRating,
    JSON.stringify(book.details),
    JSON.stringify(book.extras ?? []),
    book.accent,
    book.secondaryAccent,
    book.glowAccent ?? '',
    sortOrder,
    new Date().toISOString(),
  )

  return findBook(book.slug)
}

export function updateBook(originalSlug: string, book: Book) {
  database().prepare(`
    update books set
      slug = ?, title = ?, subtitle = ?, amazon_url = ?, image = ?, image_alt = ?,
      themes = ?, synopsis = ?, age_rating = ?, details = ?, extras = ?, accent = ?, secondary_accent = ?, glow_accent = ?, updated_at = ?
    where slug = ?
  `).run(
    book.slug,
    book.title,
    book.subtitle,
    book.amazonUrl,
    book.image,
    book.imageAlt,
    JSON.stringify(book.themes),
    JSON.stringify(book.synopsis),
    book.ageRating,
    JSON.stringify(book.details),
    JSON.stringify(book.extras ?? []),
    book.accent,
    book.secondaryAccent,
    book.glowAccent ?? '',
    new Date().toISOString(),
    originalSlug,
  )

  return findBook(book.slug)
}

export function removeBook(slug: string) {
  return Number(database().prepare('delete from books where slug = ?').run(slug).changes) > 0
}

export function moveBook(slug: string, direction: 'up' | 'down') {
  const sqlite = database()
  const slugs = (sqlite
    .prepare('select slug from books order by sort_order, title collate nocase')
    .all() as unknown as { slug: string }[]).map(row => row.slug)

  const index = slugs.indexOf(slug)
  if (index === -1) return null

  const target = direction === 'up' ? index - 1 : index + 1
  if (target >= 0 && target < slugs.length) {
    ;[slugs[index], slugs[target]] = [slugs[target]!, slugs[index]!]

    // Reescreve a ordem inteira para normalizar empates em `sort_order`.
    const update = sqlite.prepare('update books set sort_order = ? where slug = ?')
    sqlite.exec('begin')
    try {
      slugs.forEach((value, position) => update.run(position, value))
      sqlite.exec('commit')
    }
    catch (cause) {
      sqlite.exec('rollback')
      throw cause
    }
  }

  return listBooks()
}
