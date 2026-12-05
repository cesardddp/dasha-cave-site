import { renderMarkdown } from './markdown'

/**
 * Quantidade de caracteres exibida no feed antes do corte. Posts curtos
 * continuam aparecendo inteiros; os longos ganham o "Continuar lendo".
 */
export const EXCERPT_LIMIT = 400

export interface PostExcerpt {
  html: string
  truncated: boolean
}

/**
 * Recorta o Markdown do post em blocos inteiros (parágrafos), nunca no meio
 * de uma formatação, e devolve o HTML pronto para o feed.
 */
export function buildExcerpt(content: string | null, fallback?: string | null): PostExcerpt {
  const source = (content ?? '').trim()

  if (!source) return { html: renderMarkdown(null, fallback), truncated: false }
  if (source.length <= EXCERPT_LIMIT) return { html: renderMarkdown(source), truncated: false }

  const kept = keepParagraphs(source, EXCERPT_LIMIT)
  if (!kept) return { html: renderMarkdown(source), truncated: false }

  return { html: renderMarkdown(kept), truncated: true }
}

function keepParagraphs(source: string, limit: number): string {
  const paragraphs = source.split(/\n{2,}/)
  const kept: string[] = []
  let length = 0

  for (const paragraph of paragraphs) {
    if (length + paragraph.length > limit) break
    kept.push(paragraph)
    length += paragraph.length + 2
  }

  if (kept.length) return kept.join('\n\n').trim()

  // Primeiro parágrafo já estoura o limite: corta na última frase completa.
  const head = source.slice(0, limit)
  const sentenceEnd = Math.max(
    head.lastIndexOf('. '),
    head.lastIndexOf('! '),
    head.lastIndexOf('? '),
  )

  if (sentenceEnd > 0) return head.slice(0, sentenceEnd + 1).trim()

  const lastSpace = head.lastIndexOf(' ')
  return lastSpace > 0 ? head.slice(0, lastSpace).trim() : ''
}
