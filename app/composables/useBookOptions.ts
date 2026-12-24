import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import type { Book } from '#shared/types/book'
import type { BlogOption } from '~/composables/useTypeOptions'

export function useBookOptions(books: MaybeRefOrGetter<Book[] | null | undefined>) {
  return computed<BlogOption[]>(() =>
    (toValue(books) ?? []).map(book => ({ value: book.slug, label: book.title })),
  )
}
