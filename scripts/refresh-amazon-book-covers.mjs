#!/usr/bin/env node
import { randomUUID } from 'node:crypto'
import { access, mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const maximumAmazonPageSize = 2 * 1024 * 1024
const maximumAmazonImageSize = 5 * 1024 * 1024
const markerPrefix = 'amazon_cover_refresh_v1:'
const completionKey = 'amazon_cover_refresh_except_ange_v1'

function parseArguments(argv) {
  const options = {
    apply: false,
    db: process.env.NUXT_BOOKS_DATABASE_PATH || '.data/books.sqlite',
    uploads: 'public/uploads/books',
    excludeSlug: 'ange',
    help: false,
  }

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index]
    if (argument === '--apply') {
      options.apply = true
    }
    else if (argument === '--help' || argument === '-h') {
      options.help = true
    }
    else if (argument === '--db' || argument === '--uploads' || argument === '--exclude-slug') {
      const value = argv[++index]
      if (!value || value.startsWith('--')) {
        throw new Error(`Falta um valor para ${argument}`)
      }

      if (argument === '--db') options.db = value
      if (argument === '--uploads') options.uploads = value
      if (argument === '--exclude-slug') options.excludeSlug = value
    }
    else {
      throw new Error(`Argumento desconhecido: ${argument}`)
    }
  }

  return options
}

function showHelp() {
  console.log(`Atualiza as capas de livros a partir da Amazon.

Uso:
  node scripts/refresh-amazon-book-covers.mjs
  node scripts/refresh-amazon-book-covers.mjs --apply

Opções:
  --apply                 Baixa e salva as capas (sem esta opção, apenas simula)
  --db <caminho>          Banco SQLite (padrão: NUXT_BOOKS_DATABASE_PATH ou .data/books.sqlite)
  --uploads <caminho>     Pasta persistente das capas (padrão: public/uploads/books)
  --exclude-slug <slug>   Livro a preservar (padrão: ange; também compara o título)
  --help                  Mostra esta ajuda

O script registra o progresso por livro em books_meta e não repete um lote concluído.`)
}

function normalizeIdentifier(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function getAsin(value) {
  let url
  try {
    url = new URL(value)
  }
  catch {
    return null
  }

  if (
    url.protocol !== 'https:'
    || !['amazon.com.br', 'www.amazon.com.br'].includes(url.hostname)
    || url.port
    || url.username
    || url.password
  ) {
    return null
  }

  return url.pathname.match(/\/dp\/([A-Z0-9]{10})(?:\/|$)/i)?.[1].toUpperCase() ?? null
}

async function readLimitedResponse(response, maximumSize) {
  const declaredLength = Number(response.headers.get('content-length'))
  if (Number.isFinite(declaredLength) && declaredLength > maximumSize) {
    throw new Error(`Resposta excede o limite de ${maximumSize} bytes`)
  }
  if (!response.body) {
    throw new Error('Resposta vazia')
  }

  const reader = response.body.getReader()
  const chunks = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maximumSize) {
      throw new Error(`Resposta excede o limite de ${maximumSize} bytes`)
    }
    chunks.push(value)
  }

  return Buffer.concat(chunks, total)
}

async function fetchAmazonPage(asin) {
  let response
  try {
    response = await fetch(`https://r.jina.ai/http://www.amazon.com.br/dp/${asin}`, {
      headers: { Accept: 'text/plain' },
      signal: AbortSignal.timeout(20_000),
    })
  }
  catch (cause) {
    throw new Error('Não foi possível consultar a página da Amazon', { cause })
  }

  if (!response.ok) {
    throw new Error(`A consulta à Amazon falhou (HTTP ${response.status})`)
  }

  return (await readLimitedResponse(response, maximumAmazonPageSize)).toString('utf8')
}

function findAmazonImageUrl(markdown, title) {
  const titleWords = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(word => word.length > 2)
    .slice(0, 2)

  const match = [...markdown.matchAll(/!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)/g)]
    .find(([, alt, imageUrl]) => {
      if (!/\/images\/I\//.test(imageUrl)) return false
      const normalizedAlt = alt
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
      return titleWords.length > 0 && titleWords.every(word => normalizedAlt.includes(word))
    })

  if (!match) {
    throw new Error(`Não encontrei a capa de "${title}" na página da Amazon`)
  }

  const imageUrl = new URL(match[2])
  if (
    imageUrl.protocol !== 'https:'
    || !['m.media-amazon.com', 'images-na.ssl-images-amazon.com'].includes(imageUrl.hostname)
    || imageUrl.port
    || imageUrl.username
    || imageUrl.password
  ) {
    throw new Error(`A URL da capa de "${title}" não é de um domínio Amazon permitido`)
  }

  const imagePath = imageUrl.pathname.match(/^(.*?)(?:\._[^/]+_)?\.(jpe?g|png|webp)$/i)
  if (!imagePath) {
    throw new Error(`Formato de capa não suportado para "${title}"`)
  }

  imageUrl.pathname = `${imagePath[1]}._SY1000_.${imagePath[2]}`
  return imageUrl.toString()
}

async function fetchAmazonImage(imageUrl) {
  let response
  try {
    response = await fetch(imageUrl, {
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    })
  }
  catch (cause) {
    throw new Error('Não foi possível baixar a capa da Amazon', { cause })
  }

  if (!response.ok) {
    throw new Error(`A Amazon não entregou a capa (HTTP ${response.status})`)
  }

  const image = await readLimitedResponse(response, maximumAmazonImageSize)
  const extension = imageExtension(image)
  if (!extension) {
    throw new Error('A Amazon retornou um arquivo que não é JPEG, PNG ou WebP')
  }

  return { image, extension }
}

function imageExtension(data) {
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg'
  if (
    data[0] === 0x89
    && data[1] === 0x50
    && data[2] === 0x4e
    && data[3] === 0x47
    && data[4] === 0x0d
    && data[5] === 0x0a
    && data[6] === 0x1a
    && data[7] === 0x0a
  ) {
    return 'png'
  }
  if (
    data.toString('ascii', 0, 4) === 'RIFF'
    && data.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp'
  }
  return null
}

function isCompleteMarker(value) {
  return value === 'done'
}

async function saveBookCover(sqlite, book, image, extension, uploadsPath) {
  const filename = `${randomUUID()}.${extension}`
  const filePath = path.join(uploadsPath, filename)
  const imagePath = `/api/books/images/${filename}`

  await mkdir(uploadsPath, { recursive: true })
  await writeFile(filePath, image, { flag: 'wx' })

  let alreadyDone = false
  try {
    sqlite.exec('begin immediate')
    const markerKey = `${markerPrefix}${book.slug}`
    const currentMarker = sqlite.prepare('select value from books_meta where key = ?').get(markerKey)

    if (isCompleteMarker(currentMarker?.value)) {
      sqlite.exec('rollback')
      alreadyDone = true
    }
    else {
      const result = sqlite.prepare(`
        update books set image = ?, updated_at = ? where slug = ?
      `).run(imagePath, new Date().toISOString(), book.slug)

      if (Number(result.changes) !== 1) {
        throw new Error(`O livro "${book.slug}" não foi atualizado no banco`)
      }

      sqlite.prepare(`
        insert into books_meta (key, value) values (?, 'done')
        on conflict(key) do update set value = excluded.value
      `).run(markerKey)
      sqlite.exec('commit')
    }
  }
  catch (cause) {
    let failure = cause
    try {
      sqlite.exec('rollback')
    }
    catch (rollbackCause) {
      failure = new AggregateError([cause, rollbackCause], 'Falha ao reverter a atualização da capa')
    }
    await rm(filePath, { force: true })
    throw failure
  }

  if (alreadyDone) {
    await rm(filePath, { force: true })
    return false
  }

  return true
}

async function main() {
  const options = parseArguments(process.argv.slice(2))
  if (options.help) {
    showHelp()
    return
  }

  const dbPath = path.resolve(process.cwd(), options.db)
  const uploadsPath = path.resolve(process.cwd(), options.uploads)
  try {
    await access(dbPath)
  }
  catch (cause) {
    if (cause instanceof Error && 'code' in cause && cause.code === 'ENOENT') {
      throw new Error(`Banco não encontrado: ${dbPath}`, { cause })
    }
    throw cause
  }

  const sqlite = new DatabaseSync(dbPath)
  sqlite.exec('PRAGMA busy_timeout = 5000')
  try {
    const booksTable = sqlite.prepare(
      "select name from sqlite_master where type = 'table' and name = 'books'",
    ).get()
    const metaTable = sqlite.prepare(
      "select name from sqlite_master where type = 'table' and name = 'books_meta'",
    ).get()
    if (!booksTable || !metaTable) {
      throw new Error('O banco não contém as tabelas books e books_meta')
    }

    const completedBatch = sqlite.prepare('select value from books_meta where key = ?').get(completionKey)
    if (completedBatch?.value === 'done') {
      console.log('Lote já concluído; nenhuma capa foi baixada ou alterada.')
      return
    }

    const books = sqlite.prepare(`
      select slug, title, amazon_url as amazonUrl, image
      from books
      order by sort_order, title collate nocase
    `).all()
    if (books.length === 0) {
      throw new Error('Nenhum livro foi encontrado no banco')
    }

    const excludedSlug = normalizeIdentifier(options.excludeSlug)
    const excludedBooks = books.filter(book =>
      normalizeIdentifier(book.slug) === excludedSlug
      || normalizeIdentifier(book.title) === excludedSlug,
    )
    if (excludedBooks.length !== 1) {
      throw new Error(
        `Esperava encontrar exatamente um livro para excluir ("${options.excludeSlug}"), encontrei ${excludedBooks.length}. Use --exclude-slug com o slug correto.`,
      )
    }

    const targets = books.filter(book => book.slug !== excludedBooks[0].slug)
    const markerQuery = sqlite.prepare('select value from books_meta where key = ?')
    const pending = targets.filter((book) => {
      const marker = markerQuery.get(`${markerPrefix}${book.slug}`)
      return !isCompleteMarker(marker?.value)
    })

    const invalidLinks = pending.filter(book => !getAsin(book.amazonUrl))
    if (invalidLinks.length > 0) {
      throw new Error(
        `Links Amazon inválidos; nenhum livro foi alterado: ${invalidLinks.map(book => `${book.title} (${book.slug})`).join(', ')}`,
      )
    }

    console.log(`Excluído: ${excludedBooks[0].title} (${excludedBooks[0].slug})`)
    console.log(`Pendentes: ${pending.length} de ${targets.length}`)
    if (!options.apply) {
      for (const book of pending) {
        console.log(`- ${book.title} (${book.slug}) — ASIN ${getAsin(book.amazonUrl)}`)
      }
      console.log('Simulação: nenhuma imagem ou registro foi alterado. Use --apply para executar.')
      return
    }

    let failures = 0
    for (const book of pending) {
      try {
        const asin = getAsin(book.amazonUrl)
        const markdown = await fetchAmazonPage(asin)
        const imageUrl = findAmazonImageUrl(markdown, book.title)
        const { image, extension } = await fetchAmazonImage(imageUrl)
        const updated = await saveBookCover(sqlite, book, image, extension, uploadsPath)
        console.log(updated
          ? `Atualizada: ${book.title} (${book.slug})`
          : `Já concluída: ${book.title} (${book.slug})`)
      }
      catch (cause) {
        failures++
        const message = cause instanceof Error ? cause.message : String(cause)
        console.error(`Falha em ${book.title} (${book.slug}): ${message}`)
      }
    }

    if (failures > 0) {
      throw new Error(`${failures} capa(s) falharam; os sucessos foram registrados e podem ser pulados na próxima execução`)
    }

    sqlite.exec('begin immediate')
    try {
      const unfinished = targets.filter((book) => {
        const marker = markerQuery.get(`${markerPrefix}${book.slug}`)
        return !isCompleteMarker(marker?.value)
      })
      if (unfinished.length > 0) {
        throw new Error(`Ainda há livros sem marcador: ${unfinished.map(book => book.slug).join(', ')}`)
      }

      sqlite.prepare(`
        insert into books_meta (key, value) values (?, 'done')
        on conflict(key) do update set value = excluded.value
      `).run(completionKey)
      sqlite.exec('commit')
    }
    catch (cause) {
      let failure = cause
      try {
        sqlite.exec('rollback')
      }
      catch (rollbackCause) {
        failure = new AggregateError([cause, rollbackCause], 'Falha ao registrar a conclusão do lote')
      }
      throw failure
    }

    console.log('Lote concluído. Uma nova execução não fará downloads.')
  }
  finally {
    sqlite.close()
  }
}

main().catch((cause) => {
  const message = cause instanceof Error ? cause.message : String(cause)
  console.error(`Erro: ${message}`)
  process.exitCode = 1
})
