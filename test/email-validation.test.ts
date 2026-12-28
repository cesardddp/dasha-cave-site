import { afterEach, describe, expect, it } from 'vitest'

import { checkMailDomain, clearMxCache, domainOf, normalizeEmail } from '../server/utils/email-validation'
import {
  ensureDisposableDomains,
  isDisposableEmail,
  knownDisposableDomains,
  parseDisposableDomainList,
  resetDisposableDomainCache,
} from '../server/utils/disposable-email'

afterEach(() => {
  clearMxCache()
  resetDisposableDomainCache()
})

describe('normalizeEmail', () => {
  it('remove pontos e sufixo +tag do Gmail', () => {
    expect(normalizeEmail('Nome.Sobrenome+teste@gmail.com')).toBe('nomesobrenome@gmail.com')
    expect(normalizeEmail('  a.b.c@GMAIL.com ')).toBe('abc@gmail.com')
  })

  it('trata googlemail.com como o mesmo provedor', () => {
    expect(normalizeEmail('Nome.Sobrenome@googlemail.com')).toBe('nomesobrenome@gmail.com')
  })

  it('mantém o endereço intacto em outros provedores', () => {
    expect(normalizeEmail('Nome.Sobrenome+tag@Outlook.com')).toBe('nome.sobrenome+tag@outlook.com')
  })
})

describe('domainOf', () => {
  it('extrai o domínio normalizado', () => {
    expect(domainOf('alguem@Example.COM')).toBe('example.com')
    expect(domainOf('alguem@example.com.')).toBe('example.com')
  })

  it('devolve string vazia sem @', () => {
    expect(domainOf('sem-arroba')).toBe('')
  })
})

describe('checkMailDomain', () => {
  it('aceita domínio com registro MX', async () => {
    const status = await checkMailDomain('example.com', async () => [{ exchange: 'mx.example.com' }])
    expect(status).toEqual({ status: 'ok' })
  })

  it('recusa domínio sem registros utilizáveis', async () => {
    expect(await checkMailDomain('example.com', async () => [])).toEqual({ status: 'invalid', reason: 'no_records' })
    expect(await checkMailDomain('example.com', async () => [{ exchange: '.' }]))
      .toEqual({ status: 'invalid', reason: 'no_records' })
  })

  it('traduz ENOTFOUND em domínio inválido', async () => {
    const failure = Object.assign(new Error('not found'), { code: 'ENOTFOUND' })
    const status = await checkMailDomain('example.com', async () => {
      throw failure
    })
    expect(status).toEqual({ status: 'invalid', reason: 'no_records' })
  })

  it('marca falha de rede como indisponível', async () => {
    const failure = Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })
    const status = await checkMailDomain('example.com', async () => {
      throw failure
    })
    expect(status).toEqual({ status: 'unavailable', cause: failure })
  })

  it('recusa domínio malformado sem consultar DNS', async () => {
    let calls = 0
    const status = await checkMailDomain('localhost', async () => {
      calls += 1
      return [{ exchange: 'mx.localhost' }]
    })
    expect(status).toEqual({ status: 'invalid', reason: 'malformed' })
    expect(calls).toBe(0)
  })

  it('reaproveita o cache e não repete o lookup', async () => {
    let calls = 0
    const resolver = async () => {
      calls += 1
      return [{ exchange: 'mx.example.com' }]
    }

    await checkMailDomain('example.com', resolver)
    await checkMailDomain('example.com', resolver)
    expect(calls).toBe(1)

    clearMxCache()
    await checkMailDomain('example.com', resolver)
    expect(calls).toBe(2)
  })
})

describe('parseDisposableDomainList', () => {
  it('ignora comentários, linhas vazias e entradas inválidas', () => {
    const parsed = parseDisposableDomainList('# comentário\n\nmailinator.com\n  Temp-Mail.ORG  \nnão-é-domínio\n')

    expect(parsed).toEqual(new Set(['mailinator.com', 'temp-mail.org']))
  })
})

describe('ensureDisposableDomains', () => {
  function stubFetch(body: string, status = 200) {
    const calls: string[] = []
    const impl = (async (input: RequestInfo | URL) => {
      calls.push(String(input))
      return new Response(body, { status })
    }) as typeof fetch
    return { impl, calls }
  }

  it('carrega a lista remota e passa a bloquear novos domínios', async () => {
    const { impl, calls } = stubFetch('# lista\nnovo-descartavel.dev\n')

    expect(isDisposableEmail('alguem@novo-descartavel.dev')).toBe(false)
    await ensureDisposableDomains({ fetchImpl: impl, url: 'https://lista.test/conf', ttlMs: 60_000 })

    expect(calls).toEqual(['https://lista.test/conf'])
    expect(isDisposableEmail('alguem@novo-descartavel.dev')).toBe(true)
    expect(knownDisposableDomains().has('novo-descartavel.dev')).toBe(true)
  })

  it('respeita o TTL e evita baixar de novo', async () => {
    const { impl, calls } = stubFetch('novo-descartavel.dev\n')
    const options = { fetchImpl: impl, url: 'https://lista.test/conf', ttlMs: 60_000 }

    await ensureDisposableDomains(options)
    await ensureDisposableDomains(options)

    expect(calls).toHaveLength(1)
  })

  it('mantém o fallback embutido quando o download falha', async () => {
    const { impl } = stubFetch('erro', 500)

    await expect(ensureDisposableDomains({ fetchImpl: impl, url: 'https://lista.test/conf', ttlMs: 1 })).resolves.toBeUndefined()

    expect(isDisposableEmail('alguem@mailinator.com')).toBe(true)
    expect(isDisposableEmail('alguem@novo-descartavel.dev')).toBe(false)
  })
})
