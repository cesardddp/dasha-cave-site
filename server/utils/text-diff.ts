/**
 * Utilitários de comparação de texto usados para decidir se uma edição de
 * comentário precisa passar de novo pela moderação. Sem dependências externas:
 * Levenshtein e LCS são O(n*m) e o conteúdo é limitado a 2000 caracteres.
 */

/** Limite de caracteres: acima disso a edição é considerada grande. */
export const EDIT_DISTANCE_RATIO = 0.15
/** Limite de palavras alteradas: acima disso a edição é considerada grande. */
export const EDIT_WORD_RATIO = 0.1

/** Distância de Levenshtein entre duas strings (inserção, remoção, troca). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length

  const previous = new Array<number>(b.length + 1)
  const current = new Array<number>(b.length + 1)

  for (let j = 0; j <= b.length; j++) previous[j] = j

  for (let i = 1; i <= a.length; i++) {
    current[0] = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost,
      )
    }
    for (let j = 0; j <= b.length; j++) previous[j] = current[j] ?? 0
  }

  return previous[b.length] ?? 0
}

/** Distância de Levenshtein normalizada pelo maior dos dois textos. */
export function normalizedEditDistance(previous: string, next: string): number {
  const longest = Math.max(previous.length, next.length)
  if (longest === 0) return 0
  return levenshtein(previous, next) / longest
}

function tokenize(value: string): string[] {
  // Pontuação não conta como alteração de palavra: só o vocabulário importa.
  return value
    .toLowerCase()
    .split(/\s+/)
    .map(word => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean)
}

/** Tamanho da maior subsequência comum entre duas listas de palavras. */
function longestCommonSubsequence(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0

  let previous = new Array<number>(b.length + 1).fill(0)
  let current = new Array<number>(b.length + 1).fill(0)

  for (let i = 1; i <= a.length; i++) {
    current[0] = 0
    for (let j = 1; j <= b.length; j++) {
      current[j] = a[i - 1] === b[j - 1]
        ? (previous[j - 1] ?? 0) + 1
        : Math.max(previous[j] ?? 0, current[j - 1] ?? 0)
    }
    const swap = previous
    previous = current
    current = swap
  }

  return previous[b.length] ?? 0
}

/**
 * Proporção de palavras alteradas em relação ao texto original: palavras
 * removidas + palavras inseridas, divididas pelo total de palavras anterior.
 */
export function changedWordRatio(previous: string, next: string): number {
  const oldWords = tokenize(previous)
  const newWords = tokenize(next)
  if (!oldWords.length) return newWords.length ? 1 : 0

  const common = longestCommonSubsequence(oldWords, newWords)
  const changed = (oldWords.length - common) + (newWords.length - common)
  return changed / oldWords.length
}

/**
 * Uma edição exige nova aprovação quando a distância de Levenshtein passa de
 * 15% do texto ou quando mais de 10% das palavras originais foram alteradas.
 */
export function shouldRequireReapproval(previous: string, next: string): boolean {
  if (previous === next) return false
  return normalizedEditDistance(previous, next) > EDIT_DISTANCE_RATIO
    || changedWordRatio(previous, next) > EDIT_WORD_RATIO
}
