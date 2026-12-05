import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, isAbsolute, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { downloadAmazonBookCover } from './amazon-book-import'
import { normalizeAmazonUrl } from './book-input'
import { saveBookImage } from './book-images'
import { listBooks } from './books-db'

const markerPrefix = 'amazon_cover_refresh_v1:'
const completionKey = 'amazon_cover_refresh_except_ange_v1'
const staleRunMilliseconds = 2 * 60 * 1000

interface RefreshBook {
  slug: string
  title: string
  amazonUrl: string
  image: string
}

interface StoredState {
  status?: string
  runId?: string
  updatedAt?: string
  completedAt?: string
  startedAt?: string
  error?: string
}

let activeRun: Promise<void> | undefined
let activeRunId: string | undefined

function openBooksDatabase() {
  const configured = useRuntimeConfig().booksDatabasePath
  const file = isAbsolute(configured) ? configured : resolve(process.cwd(), configured)
  mkdirSync(dirname(file), { recursive: true })
  const sqlite = new DatabaseSync(file)
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')
  return sqlite
}

function readStoredState(value: string | undefined): StoredState {
  if (value === 'done') return { status: 'done' }
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(value)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as StoredState
    }
  }
  catch {
    return {}
  }
  return {}
}

function isDone(value: string | undefined) {
  return readStoredState(value).status === 'done'
}

function normalizeIdentifier(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function isExcluded(book: RefreshBook) {
  return normalizeIdentifier(book.slug) === 'ange'
    || normalizeIdentifier(book.title) === 'ange'
}

function readBooks(sqlite: DatabaseSync) {
  return sqlite.prepare(`
    select slug, title, amazon_url as amazonUrl, image
    from books
    order by sort_order, title collate nocase
  `).all() as RefreshBook[]
}

function saveMarker(sqlite: DatabaseSync, key: string, value: string) {
  sqlite.prepare(`
    insert into books_meta (key, value) values (?, ?)
    on conflict(key) do update set value = excluded.value
  `).run(key, value)
}

function rollbackOrThrow(sqlite: DatabaseSync, cause: unknown, message: string): never {
  try {
    sqlite.exec('rollback')
  }
  catch (rollbackCause) {
    throw new AggregateError([cause, rollbackCause], message)
  }
  throw cause
}

function getState(sqlite: DatabaseSync, books = readBooks(sqlite)) {
  const readMarker = sqlite.prepare('select value from books_meta where key = ?')
  const batchState = readStoredState(readMarker.get(completionKey)?.value)
  const bookStates = books.map((book) => {
    const excluded = isExcluded(book)
    const stored = readStoredState(readMarker.get(`${markerPrefix}${book.slug}`)?.value)
    return {
      slug: book.slug,
      title: book.title,
      status: excluded
        ? 'excluded'
        : stored.status === 'done'
          ? 'completed'
          : stored.status === 'failed'
            ? 'failed'
            : 'pending',
      image: book.image,
      updatedAt: stored.updatedAt ?? stored.completedAt,
      error: stored.status === 'failed' ? stored.error : undefined,
    }
  })

  const targets = bookStates.filter(book => book.status !== 'excluded')
  const completed = targets.filter(book => book.status === 'completed').length
  const pending = targets.filter(book => book.status === 'pending').length
  const failed = targets.filter(book => book.status === 'failed').length
  const batchIsDone = batchState.status === 'done' || targets.length > 0 && completed === targets.length
  const persistedRunIsFresh = batchState.status === 'running'
    && batchState.updatedAt
    && Date.now() - Date.parse(batchState.updatedAt) < staleRunMilliseconds
  const status = batchIsDone
    ? 'completed'
    : activeRun || persistedRunIsFresh
      ? 'running'
      : batchState.status === 'running'
        ? 'interrupted'
        : batchState.status === 'failed' || failed > 0
          ? 'failed'
          : 'pending'

  return {
    status,
    runId: batchState.runId ?? activeRunId,
    startedAt: batchState.startedAt,
    updatedAt: batchState.updatedAt,
    error: batchState.error,
    total: targets.length,
    completed,
    pending,
    failed,
    excluded: bookStates.filter(book => book.status === 'excluded').map(book => book.slug),
    books: bookStates,
  }
}

export function getAmazonBookCoverRefreshStatus() {
  listBooks()
  const sqlite = openBooksDatabase()
  try {
    return getState(sqlite)
  }
  finally {
    sqlite.close()
  }
}

async function runRefresh(books: RefreshBook[], runId: string, startedAt: string) {
  const sqlite = openBooksDatabase()
  const readMarker = sqlite.prepare('select value from books_meta where key = ?')
  let failures = 0
  try {
    for (const book of books) {
      const markerKey = `${markerPrefix}${book.slug}`
      if (isDone(readMarker.get(markerKey)?.value)) continue

      try {
        const image = await downloadAmazonBookCover(book.amazonUrl, book.title)
        const imagePath = await saveBookImage(image)
        const updatedAt = new Date().toISOString()
        sqlite.exec('begin immediate')
        try {
          const currentMarker = readMarker.get(markerKey)?.value
          if (!isDone(currentMarker)) {
            const result = sqlite.prepare(`
              update books set image = ?, updated_at = ? where slug = ?
            `).run(imagePath, updatedAt, book.slug)
            if (Number(result.changes) !== 1) {
              throw new Error(`O livro "${book.slug}" não foi encontrado para atualização`)
            }
            saveMarker(sqlite, markerKey, JSON.stringify({
              status: 'done',
              image: imagePath,
              updatedAt,
              runId,
            }))
          }
          saveMarker(sqlite, completionKey, JSON.stringify({
            status: 'running',
            runId,
            startedAt,
            updatedAt,
          }))
          sqlite.exec('commit')
        }
        catch (cause) {
          rollbackOrThrow(sqlite, cause, 'Falha ao reverter a gravação da capa')
        }
      }
      catch (cause) {
        failures++
        const error = cause instanceof Error ? cause.message : String(cause)
        const updatedAt = new Date().toISOString()
        sqlite.exec('begin immediate')
        try {
          saveMarker(sqlite, markerKey, JSON.stringify({ status: 'failed', error, updatedAt, runId }))
          saveMarker(sqlite, completionKey, JSON.stringify({
            status: 'running',
            runId,
            startedAt,
            updatedAt,
          }))
          sqlite.exec('commit')
        }
        catch (writeCause) {
          rollbackOrThrow(sqlite, writeCause, 'Falha ao registrar o erro da capa')
        }
      }
    }

    const remaining = books.filter(book => !isDone(readMarker.get(`${markerPrefix}${book.slug}`)?.value))
    if (remaining.length === 0 && failures === 0) {
      saveMarker(sqlite, completionKey, 'done')
    }
    else {
      saveMarker(sqlite, completionKey, JSON.stringify({
        status: 'failed',
        runId,
        updatedAt: new Date().toISOString(),
        error: `${remaining.length} capa(s) pendente(s) ou com falha`,
      }))
    }
  }
  catch (cause) {
    const error = cause instanceof Error ? cause.message : String(cause)
    saveMarker(sqlite, completionKey, JSON.stringify({
      status: 'failed',
      runId,
      updatedAt: new Date().toISOString(),
      error,
    }))
    console.error('[amazon-book-cover-refresh] Falha ao executar a atualização', cause)
  }
  finally {
    sqlite.close()
  }
}

export function startAmazonBookCoverRefresh(force: boolean) {
  listBooks()
  const sqlite = openBooksDatabase()
  let runId = ''
  let startedAt = ''
  let books: RefreshBook[] = []
  let transactionOpen = false

  try {
    books = readBooks(sqlite).filter(book => !isExcluded(book))
    if (books.length === 0) {
      throw createError({ statusCode: 409, message: 'Nenhum livro elegível encontrado; Ange é excluído' })
    }
    books.forEach(book => normalizeAmazonUrl(book.amazonUrl))

    sqlite.exec('begin immediate')
    transactionOpen = true
    const batchValue = sqlite.prepare('select value from books_meta where key = ?').get(completionKey)?.value
    const batch = readStoredState(batchValue)
    const runIsFresh = batch.status === 'running'
      && batch.updatedAt
      && Date.now() - Date.parse(batch.updatedAt) < staleRunMilliseconds

    const readMarker = sqlite.prepare('select value from books_meta where key = ?')
    const isBatchDone = isDone(batchValue)
      || books.every(book => isDone(readMarker.get(`${markerPrefix}${book.slug}`)?.value))
    if (isBatchDone && !force) {
      sqlite.exec('rollback')
      transactionOpen = false
      return { started: false, status: 'already_completed', state: getState(sqlite, readBooks(sqlite)) }
    }

    if (activeRun || runIsFresh) {
      sqlite.exec('rollback')
      transactionOpen = false
      return { started: false, status: 'already_running', state: getState(sqlite, readBooks(sqlite)) }
    }

    if (force) {
      const clearMarker = sqlite.prepare('delete from books_meta where key = ?')
      books.forEach(book => clearMarker.run(`${markerPrefix}${book.slug}`))
    }

    runId = randomUUID()
    const now = new Date().toISOString()
    startedAt = now
    saveMarker(sqlite, completionKey, JSON.stringify({
      status: 'running',
      runId,
      startedAt: now,
      updatedAt: now,
    }))
    sqlite.exec('commit')
    transactionOpen = false
  }
  catch (cause) {
    if (transactionOpen) {
      rollbackOrThrow(sqlite, cause, 'Falha ao liberar a atualização das capas')
    }
    throw cause
  }
  finally {
    sqlite.close()
  }

  activeRunId = runId
  activeRun = Promise.resolve()
    .then(() => runRefresh(books, runId, startedAt))
    .catch((cause) => {
      console.error('[amazon-book-cover-refresh] Falha inesperada na tarefa', cause)
    })
    .finally(() => {
      activeRun = undefined
      activeRunId = undefined
    })

  return { started: true, status: 'started', runId }
}
