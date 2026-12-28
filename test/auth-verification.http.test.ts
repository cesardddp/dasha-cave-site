import type { AddressInfo } from 'node:net'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { simpleParser } from 'mailparser'
import { SMTPServer } from 'smtp-server'
import { afterAll, describe, expect, it } from 'vitest'
import { fetch, setup } from '@nuxt/test-utils/e2e'

// Seam: confirmação de e-mail e recuperação de senha. O servidor de e-mail é um
// SMTP falso local, então o teste exercita o transporte real (Nodemailer) e
// consegue recuperar o token do link.
interface CapturedMail {
  from: string
  to: string
  subject: string
  html: string
  text: string
}

const outbox: CapturedMail[] = []

const mailServer = new SMTPServer({
  authOptional: true,
  disabledCommands: ['STARTTLS'],
  logger: false,
  onData(stream, _session, callback) {
    const chunks: Buffer[] = []
    stream.on('data', chunk => chunks.push(chunk as Buffer))
    stream.on('end', async () => {
      try {
        const parsed = await simpleParser(Buffer.concat(chunks))
        const addresses = (value?: { value?: Array<{ address?: string }> }) =>
          (value?.value ?? []).map(entry => entry.address ?? '').filter(Boolean).join(', ')
        outbox.push({
          from: addresses(parsed.from),
          to: addresses(parsed.to),
          subject: parsed.subject ?? '',
          html: typeof parsed.html === 'string' ? parsed.html : '',
          text: parsed.text ?? '',
        })
      }
      catch {
        outbox.push({ from: '', to: '', subject: '', html: '', text: '' })
      }
      callback()
    })
    stream.on('error', error => callback(error as Error))
  },
})

await new Promise<void>(resolve => mailServer.listen(0, '127.0.0.1', resolve))
const smtpPort = (mailServer.server.address() as AddressInfo).port

const databaseDir = mkdtempSync(join(tmpdir(), 'dasha-auth-mail-'))
const databasePath = join(databaseDir, 'blog.sqlite')

await setup({
  server: true,
  setupTimeout: 240_000,
  env: {
    NUXT_DATABASE_PATH: databasePath,
    NUXT_APP_SECRET: 'teste-de-integracao-da-verificacao-de-email-1234567890',
    NUXT_ADMIN_USER_IDS: '',
    NUXT_SMTP_HOST: '127.0.0.1',
    NUXT_SMTP_PORT: String(smtpPort),
    NUXT_SMTP_USER: '',
    NUXT_SMTP_PASS: '',
    NUXT_MAIL_FROM: 'Dasha Cave Blog <nao-responda@dashacave.test>',
    NUXT_PUBLIC_SITE_URL: 'https://dashacave.test',
  },
})

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    mailServer.close(error => error ? reject(error) : resolve())
  })
  rmSync(databaseDir, { recursive: true, force: true })
})

interface ApiResponse<T = any> {
  status: number
  data: T
  cookie: string
}

const PASSWORD = 'senha-forte-123'

async function api<T = any>(
  path: string,
  options: { method?: string, body?: unknown, cookie?: string, headers?: Record<string, string> } = {},
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = { accept: 'application/json', ...options.headers }
  if (options.body !== undefined)
    headers['content-type'] = 'application/json'
  if (options.cookie)
    headers.cookie = options.cookie

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const text = await response.text()

  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  }
  catch {
    data = text
  }

  const sessionCookie = response.headers
    .getSetCookie()
    .map(value => value.split(';')[0])
    .find(value => value.startsWith('nuxt-auth-session='))

  return { status: response.status, data, cookie: sessionCookie ?? '' }
}

function mailsTo(email: string): CapturedMail[] {
  return outbox.filter(mail => mail.to === email)
}

function tokenFrom(mail: CapturedMail, path: string): string {
  const match = mail.text.match(new RegExp(`${path}\\?token=([\\w-]+)`))
  if (!match?.[1])
    throw new Error(`Token ausente no e-mail enviado para ${mail.to}`)
  return match[1]
}

let registerIpCounter = 0

// O limite por IP é 5/min; cada cadastro usa um IP próprio para o teste
// exercitar as regras de e-mail em vez do rate limit.
async function register(name: string, email: string, ip?: string) {
  registerIpCounter++
  return await api<{ message: string }>('/api/auth/register', {
    method: 'POST',
    body: { name, email, password: PASSWORD },
    headers: { 'cf-connecting-ip': ip ?? `198.51.100.${registerIpCounter}` },
  })
}

async function waitForMail(email: string, subject: string): Promise<CapturedMail> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const mail = outbox.find(message => message.to === email && message.subject.includes(subject))
    if (mail)
      return mail
    await new Promise(resolve => setTimeout(resolve, 20))
  }

  throw new Error(`E-mail "${subject}" não chegou para ${email}`)
}

async function login(email: string, password = PASSWORD) {
  return await api<{ id: number, role: string }>('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  })
}

describe('cadastro e confirmação de e-mail', () => {
  const email = 'helena@dashacave.test'
  let verificationToken = ''

  it('recusa e-mails descartáveis', async () => {
    const response = await register('Conta Temporária', 'teste@mailinator.com')

    expect(response.status).toBe(400)
  })

  it('cadastra sem abrir sessão e envia o link de confirmação', async () => {
    const created = await register('Helena Nova', email)

    expect(created.status).toBe(201)
    expect(created.data).toEqual({
      message: 'Se o cadastro puder ser concluído, enviaremos um e-mail de confirmação.',
    })
    expect(created.cookie).toBe('')

    const mail = await waitForMail(email, 'Confirme seu e-mail')
    expect(mail.from).toContain('nao-responda@dashacave.test')
    expect(mail.html).toContain('Helena Nova')
    expect(mail.text).toContain('https://dashacave.test/verificar?token=')

    verificationToken = tokenFrom(mail, 'https://dashacave.test/verificar')
  })

  it('não revela se o endereço já está cadastrado', async () => {
    const before = mailsTo(email).length
    const response = await register('Outro Nome', email)

    expect(response.status).toBe(201)
    expect(response.data).toEqual({
      message: 'Se o cadastro puder ser concluído, enviaremos um e-mail de confirmação.',
    })
    expect(mailsTo(email)).toHaveLength(before)
  })

  it('recusa alias do Gmail que aponta para uma conta existente', async () => {
    const created = await register('Helena Alias', 'helena.alias@gmail.com', '203.0.113.11')
    expect(created.status).toBe(201)

    const alias = await register('Helena Alias', 'h.e.l.e.n.a.a.l.i.a.s+teste@gmail.com', '203.0.113.12')

    expect(alias.status).toBe(400)
    expect(alias.data.message).toContain('já está cadastrado')
  })

  it('permite endereços distintos no mesmo provedor', async () => {
    const response = await register('Helena Outra', 'helena.outra@gmail.com', '203.0.113.13')

    expect(response.status).toBe(201)
  })

  it('recusa o login enquanto o e-mail não foi confirmado', async () => {
    const response = await login(email)

    expect(response.status).toBe(403)
    expect(response.data.data.code).toBe('email_not_verified')
  })

  it('não reenvia dentro do intervalo mínimo', async () => {
    const before = mailsTo(email).length
    const response = await api<{ sent: boolean }>('/api/auth/resend-verification', {
      method: 'POST',
      body: { email },
    })

    expect(response.status).toBe(202)
    expect(response.data.sent).toBe(true)
    expect(mailsTo(email)).toHaveLength(before)
  })

  it('recusa token inválido com 400', async () => {
    const response = await api('/api/auth/verify', { method: 'POST', body: { token: 'token-inventado' } })

    expect(response.status).toBe(400)
  })

  it('confirma o e-mail e libera o login', async () => {
    const verified = await api<{ verified: boolean }>('/api/auth/verify', {
      method: 'POST',
      body: { token: verificationToken },
    })
    expect(verified.status).toBe(200)
    expect(verified.data.verified).toBe(true)

    const session = await login(email)
    expect(session.status).toBe(200)
    expect(session.data.role).toBe('commenter')
    expect(session.cookie).toBeTruthy()

    const logout = await api('/api/auth/logout', { method: 'POST', cookie: session.cookie })
    expect(logout.status).toBe(200)

    const staleSession = await api('/api/auth/me', { cookie: session.cookie })
    expect(staleSession.status).toBe(204)
    expect(staleSession.data).toBeNull()
  })

  it('não aceita o mesmo token duas vezes', async () => {
    const reused = await api('/api/auth/verify', { method: 'POST', body: { token: verificationToken } })

    expect(reused.status).toBe(400)
  })

  it('não reenvia confirmação para conta já verificada', async () => {
    const before = mailsTo(email).length
    const response = await api('/api/auth/resend-verification', { method: 'POST', body: { email } })

    expect(response.status).toBe(202)
    expect(mailsTo(email)).toHaveLength(before)
  })

  it('responde igual para e-mail desconhecido', async () => {
    const response = await api<{ sent: boolean }>('/api/auth/resend-verification', {
      method: 'POST',
      body: { email: 'ninguem@dashacave.test' },
    })

    expect(response.status).toBe(202)
    expect(response.data.sent).toBe(true)
    expect(response.data).toEqual({ sent: true, message: 'Se este e-mail estiver cadastrado, enviaremos um novo link de confirmação.' })
    expect(mailsTo('ninguem@dashacave.test')).toHaveLength(0)
  })
})

describe('recuperação de senha', () => {
  const email = 'otavio@dashacave.test'
  const newPassword = 'outra-senha-456'
  let resetToken = ''
  let sessionCookie = ''

  it('envia o link de redefinição para uma conta existente', async () => {
    const created = await register('Otávio Antigo', email)
    expect(created.status).toBe(201)

    const response = await api<{ sent: boolean }>('/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    })
    expect(response.status).toBe(202)
    expect(response.data.sent).toBe(true)
    const confirmation = await waitForMail(email, 'Confirme seu e-mail')
    const verificationToken = tokenFrom(confirmation, 'https://dashacave.test/verificar')
    expect((await api('/api/auth/verify', {
      method: 'POST',
      body: { token: verificationToken },
    })).status).toBe(200)

    const activeSession = await login(email)
    expect(activeSession.status).toBe(200)
    sessionCookie = activeSession.cookie

    const resetMail = await waitForMail(email, 'Redefinir sua senha')
    expect(resetMail.text).toContain('https://dashacave.test/redefinir-senha?token=')

    resetToken = tokenFrom(resetMail, 'https://dashacave.test/redefinir-senha')
  })

  it('responde igual para e-mail desconhecido', async () => {
    const response = await api<{ sent: boolean }>('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'ninguem@dashacave.test' },
    })

    expect(response.status).toBe(202)
    expect(response.data.sent).toBe(true)
    expect(response.data).toEqual({ sent: true, message: 'Se este e-mail estiver cadastrado, enviaremos as instruções para redefinir a senha.' })
    expect(mailsTo('ninguem@dashacave.test')).toHaveLength(0)
  })

  it('valida o tamanho da nova senha', async () => {
    const response = await api('/api/auth/reset-password', {
      method: 'POST',
      body: { token: resetToken, password: '123' },
    })

    expect(response.status).toBe(400)
  })

  it('troca a senha e já deixa o e-mail confirmado', async () => {
    const reset = await api<{ reset: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: { token: resetToken, password: newPassword },
    })
    expect(reset.status).toBe(200)
    expect(reset.data.reset).toBe(true)

    const staleSession = await api('/api/auth/me', { cookie: sessionCookie })
    expect(staleSession.status).toBe(204)
    expect(staleSession.data).toBeNull()

    expect((await login(email)).status).toBe(401)
    const session = await login(email, newPassword)
    expect(session.status).toBe(200)
  })

  it('não aceita o mesmo token de redefinição duas vezes', async () => {
    const reused = await api('/api/auth/reset-password', {
      method: 'POST',
      body: { token: resetToken, password: 'mais-uma-senha-789' },
    })

    expect(reused.status).toBe(400)
  })
})
