import { describe, expect, it } from 'vitest'

import { buildExcerpt, EXCERPT_LIMIT } from '~/utils/post-excerpt'
import { formatPostDate, renderMarkdown } from '~/utils/markdown'

describe('buildExcerpt', () => {
  it('mantém o texto curto inteiro e não pede "continuar lendo"', () => {
    const content = 'Primeiro parágrafo.\n\nSegundo parágrafo com **destaque**.'
    const excerpt = buildExcerpt(content)

    expect(excerpt.truncated).toBe(false)
    expect(excerpt.html).toBe(renderMarkdown(content))
  })

  it('não corta um post exatamente no limite', () => {
    const content = 'a'.repeat(EXCERPT_LIMIT)
    const excerpt = buildExcerpt(content)

    expect(excerpt.truncated).toBe(false)
  })

  it('corta em parágrafos inteiros quando o texto passa do limite', () => {
    // Cada parágrafo tem ~136 caracteres: só os dois primeiros cabem no limite.
    const paragraph = `Frase completa. ${'palavra '.repeat(15)}`
    const content = Array.from({ length: 4 }, () => paragraph).join('\n\n')

    const excerpt = buildExcerpt(content)

    expect(excerpt.truncated).toBe(true)
    expect(excerpt.html).toBe(renderMarkdown([paragraph, paragraph].join('\n\n').trim()))
  })

  it('corta na última frase quando o primeiro parágrafo já estoura', () => {
    const content = `${'Frase completa. '.repeat(200)}Frase cortada no meio`

    const excerpt = buildExcerpt(content)

    expect(excerpt.truncated).toBe(true)
    expect(excerpt.html.trimEnd().endsWith('</p>')).toBe(true)
    expect(excerpt.html).toContain('Frase completa.')
    expect(excerpt.html).not.toContain('Frase cortada')
  })

  it('usa a descrição quando o conteúdo está vazio', () => {
    expect(buildExcerpt('', 'Só a descrição.').html).toContain('Só a descrição.')
    expect(buildExcerpt(null, 'Só a descrição.').truncated).toBe(false)
    expect(buildExcerpt(null).html).toBe('')
  })
})

describe('formatPostDate', () => {
  it('formata a data em pt-BR no padrão curto do blog', () => {
    expect(formatPostDate('2025-11-14T12:00:00.000Z')).toBe('14 de nov. de 2025')
  })
})

describe('renderMarkdown', () => {
  it('remove atributos de evento do HTML do Markdown', () => {
    expect(renderMarkdown('<img src="x" onerror="alert(1)">')).not.toContain('onerror')
  })
})
