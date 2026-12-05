export type BookCatalogView = 'estante' | 'lista' | 'carrossel'

export interface BookCatalogViewOption {
  id: BookCatalogView
  label: string
  icon: string
}

// Ordem em que as visualizações aparecem no seletor flutuante.
export const BOOK_CATALOG_VIEWS: BookCatalogViewOption[] = [
  { id: 'estante', label: 'Estante', icon: 'lucide:layout-grid' },
  { id: 'lista', label: 'Lista', icon: 'lucide:rows-3' },
  { id: 'carrossel', label: 'Carrossel', icon: 'lucide:gallery-horizontal' },
]

export const BOOK_CATALOG_VIEW_STORAGE_KEY = 'livros:view'

// O carrossel é a vitrine principal do catálogo.
const DEFAULT_VIEW: BookCatalogView = 'carrossel'

function isBookCatalogView(value: unknown): value is BookCatalogView {
  return BOOK_CATALOG_VIEWS.some(option => option.id === value)
}

function readStoredView(): BookCatalogView | null {
  if (!import.meta.client) return null

  try {
    const stored = window.localStorage.getItem(BOOK_CATALOG_VIEW_STORAGE_KEY)
    return isBookCatalogView(stored) ? stored : null
  } catch {
    // localStorage bloqueado (modo privado, cookies restritos): usa o padrão.
    return null
  }
}

/**
 * Visualização atual do catálogo de livros. A troca acontece só em runtime:
 * nada muda na URL nem dispara novo render no servidor. A preferência é lida
 * no `onMounted` (e não no setup) para o HTML do servidor e o do cliente
 * continuarem idênticos na hidratação.
 */
export function useBookCatalogView() {
  const view = ref<BookCatalogView>(DEFAULT_VIEW)

  onMounted(() => {
    const stored = readStoredView()
    if (stored) view.value = stored
  })

  watch(view, (next) => {
    if (!import.meta.client) return

    try {
      window.localStorage.setItem(BOOK_CATALOG_VIEW_STORAGE_KEY, next)
    } catch {
      // Sem persistência: a troca em runtime continua funcionando.
    }
  })

  function setView(next: BookCatalogView) {
    if (isBookCatalogView(next)) view.value = next
  }

  return { view, setView, views: BOOK_CATALOG_VIEWS }
}
