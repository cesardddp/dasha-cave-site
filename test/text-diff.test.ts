import { describe, expect, it } from 'vitest'
import {
  changedWordRatio,
  levenshtein,
  normalizedEditDistance,
  shouldRequireReapproval,
} from '../server/utils/text-diff'

describe('levenshtein', () => {
  it('devolve zero para textos iguais', () => {
    expect(levenshtein('abc', 'abc')).toBe(0)
  })

  it('conta inserções, remoções e trocas', () => {
    expect(levenshtein('', 'abc')).toBe(3)
    expect(levenshtein('abc', '')).toBe(3)
    expect(levenshtein('kitten', 'sitting')).toBe(3)
  })
})

describe('normalizedEditDistance', () => {
  it('normaliza pelo maior texto', () => {
    expect(normalizedEditDistance('abcd', 'abce')).toBeCloseTo(0.25)
  })

  it('textos vazios não geram divisão por zero', () => {
    expect(normalizedEditDistance('', '')).toBe(0)
  })
})

describe('changedWordRatio', () => {
  it('conta palavras removidas e inseridas', () => {
    // 1 palavra removida + 1 inserida em 4 originais => 0.5
    expect(changedWordRatio('um dois três quatro', 'um dois três cinco')).toBeCloseTo(0.5)
  })

  it('trocar duas palavras conta remoção e inserção de cada uma', () => {
    expect(changedWordRatio('um dois três quatro', 'um dois cinco seis')).toBeCloseTo(1)
  })

  it('ignora caixa e pontuação nas bordas', () => {
    expect(changedWordRatio('Bom texto, gostei!', 'bom texto gostei')).toBe(0)
  })

  it('texto original vazio considera tudo novo', () => {
    expect(changedWordRatio('', 'novo texto')).toBe(1)
    expect(changedWordRatio('', '')).toBe(0)
  })
})

describe('shouldRequireReapproval', () => {
  const original = 'Achei o texto muito bom e recomendo a leitura para todos os amigos.'

  it('ajuste pequeno mantém o comentário aprovado', () => {
    expect(shouldRequireReapproval(original, `${original}!`)).toBe(false)
  })

  it('texto idêntico nunca pede reaprovação', () => {
    expect(shouldRequireReapproval(original, original)).toBe(false)
  })

  it('reescrita grande pede reaprovação', () => {
    expect(shouldRequireReapproval(original, 'Discordo completamente de tudo o que foi dito aqui.')).toBe(true)
  })

  it('basta uma das duas proporções passar do limite', () => {
    // Mesmo texto com uma palavra trocada: distância de caracteres pequena,
    // mas a proporção de palavras alteradas já passa de 10%.
    const words = 'um dois três quatro cinco seis sete oito nove dez'.split(' ')
    const edited = [...words]
    edited[9] = 'onze'
    expect(shouldRequireReapproval(words.join(' '), edited.join(' '))).toBe(true)
  })
})
