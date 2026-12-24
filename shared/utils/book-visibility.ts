import type { Book } from '../types/book'

const hiddenBookPreorderSlugs = new Set(['eu-fui-uma-boa-garota'])
const preorderNoticePattern = /pré-venda/i

export function isBookPreorderHidden(slug: string) {
  return hiddenBookPreorderSlugs.has(slug)
}

export function visibleBookSubtitle(book: Pick<Book, 'slug' | 'subtitle'>) {
  if (isBookPreorderHidden(book.slug) && preorderNoticePattern.test(book.subtitle))
    return ''

  return book.subtitle
}

export function visibleBookDetails(book: Pick<Book, 'slug' | 'details'>) {
  if (!isBookPreorderHidden(book.slug)) return book.details

  return book.details.filter(detail => !preorderNoticePattern.test(detail))
}
