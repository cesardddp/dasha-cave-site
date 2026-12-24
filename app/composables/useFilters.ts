import { computed, ref, watch } from 'vue'

export function useFilters() {
  const route = useRoute()
  const router = useRouter()
  const filterType = ref('')
  const filterBookSlug = ref('')
  const hasFilters = computed(() => Boolean(filterType.value || filterBookSlug.value))

  function readFiltersFromQuery() {
    const type = route.query.tipo
    const bookSlug = route.query['filtro-livro']
    filterType.value = typeof type === 'string' ? type : ''
    filterBookSlug.value = typeof bookSlug === 'string' ? bookSlug : ''
  }

  function syncFiltersToQuery() {
    const query = { ...route.query }
    if (filterType.value) query.tipo = filterType.value
    else delete query.tipo
    if (filterBookSlug.value) query['filtro-livro'] = filterBookSlug.value
    else delete query['filtro-livro']

    if (
      query.tipo === route.query.tipo
      && query['filtro-livro'] === route.query['filtro-livro']
    ) return

    void router.replace({ query })
  }

  readFiltersFromQuery()
  watch(() => [route.query.tipo, route.query['filtro-livro']], readFiltersFromQuery)
  watch([filterType, filterBookSlug], syncFiltersToQuery)

  return { filterType, filterBookSlug, hasFilters }
}
