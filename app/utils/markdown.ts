import { marked } from 'marked'

/** Renderiza Markdown do post, caindo na descrição quando o conteúdo está vazio. */
export function renderMarkdown(content: string | null, fallback?: string | null): string {
  return marked.parse(content || fallback || '', { async: false }) as string
}

/** Data de publicação no formato curto usado no blog (ex.: "14 de nov. de 2025"). */
export function formatPostDate(value: string): string {
  return new Date(value).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}
