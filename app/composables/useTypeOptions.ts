import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import type { GqlPostSummary } from '~/graphql/graphql-env'
import { BOOK_EXTRA_POST_TYPE, postTypeLabel } from '~~/shared/utils/post-types'

export interface BlogOption {
  value: string
  label: string
}

export function useTypeOptions(posts: MaybeRefOrGetter<GqlPostSummary[] | null | undefined>) {
  return computed(() => {
    const types = new Set((toValue(posts) ?? []).map(post => post.type).filter(Boolean))
    types.add(BOOK_EXTRA_POST_TYPE)
    return [...types].map(type => ({ value: type, label: postTypeLabel(type) }))
  })
}
