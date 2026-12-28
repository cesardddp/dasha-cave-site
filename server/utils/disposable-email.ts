// Lista curada de domínios de e-mail descartável/temporário conhecidos.
// A correspondência é por sufixo: bloquear o domínio pai também bloqueia
// qualquer subdomínio dele (ex.: `x@mailinator.com` e `a.b@mailinator.com`).
// Provedores legítimos (gmail.com, outlook.com etc.) ficam de fora de propósito.
//
// Esta lista é o fallback: em runtime tentamos carregar uma lista pública e
// atualizada (ver `ensureDisposableDomains`), mas o cadastro nunca depende
// dela para funcionar.
const DISPOSABLE_DOMAINS = new Set([
  '10minutemail.com', '10minutemail.net', '10minutemail.org', '10minutemail.co.uk',
  '10minutemail.de', '10minutemail.ru', '10minutemail.fr', '10minutemail.xyz',
  '10minutemail.cf', '10minutemail.ga', '10minutemail.gq', '10minutemail.ml', '10minutemail.tk',
  '10mail.com', '10mail.net', '10mail.org', '10mail.de',
  '20mail.it', '20mail.com', '20mail.net', '20mail.org',
  '33mail.com', '44mail.com', '55mail.com',
  'binkmail.com', 'bobmail.info',
  'cool.fr.nf',
  'disposableinbox.com', 'disposableinbox.net', 'disposableinbox.org',
  'disposablemail.com', 'disposablemail.net', 'disposablemail.org', 'disposablemail.de',
  'fakeinbox.com', 'fakeinbox.net', 'fakeinbox.org', 'fakeinbox.de', 'fakeinbox.ru',
  'fakeinbox.co.uk', 'fakeinbox.fr', 'fakeinbox.xyz', 'fakeinbox.cf', 'fakeinbox.ga',
  'fakeinbox.gq', 'fakeinbox.ml', 'fakeinbox.tk',
  'getnada.com', 'getnada.net', 'getnada.org',
  'grr.la',
  'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'guerrillamail.biz',
  'guerrillamail.de', 'guerrillamail.info', 'guerrillamailblock.com',
  'jetable.com', 'jetable.net', 'jetable.org', 'jetable.fr',
  'mailcatch.com', 'mailcatch.net', 'mailcatch.org',
  'maildrop.cc', 'maildrop.com', 'maildrop.net', 'maildrop.org', 'maildrop.de',
  'maildrop.ru', 'maildrop.co.uk', 'maildrop.fr', 'maildrop.xyz', 'maildrop.cf',
  'maildrop.ga', 'maildrop.gq', 'maildrop.ml', 'maildrop.tk',
  'mailforspam.com', 'mailforspam.net', 'mailforspam.org',
  'mailinator.com', 'mailinator.net', 'mailinator.org', 'mailinator.de', 'mailinator.ru',
  'mailinator.co.uk', 'mailinator.fr', 'mailinator.xyz', 'mailinator.cf', 'mailinator.ga',
  'mailinator.gq', 'mailinator.ml', 'mailinator.tk',
  'mailnesia.com', 'mailnesia.net', 'mailnesia.org',
  'mailtemp.info', 'mailtemp.net', 'mailtemp.org', 'mailtemp.de',
  'mintemail.com',
  'nada.club', 'nada.cool', 'nada.date', 'nada.design', 'nada.dev', 'nada.dog',
  'nada.download', 'nada.earth', 'nada.email', 'nada.fitness', 'nada.fyi',
  'nada.gallery', 'nada.gift', 'nada.gives', 'nada.glass', 'nada.graphics',
  'nada.guide', 'nada.guru', 'nada.haus', 'nada.health', 'nada.help', 'nada.hiphop',
  'nada.hockey', 'nada.horse', 'nada.house', 'nada.immo', 'nada.immobilien',
  'nada.ink', 'nada.institute', 'nada.international', 'nada.investments', 'nada.jetzt',
  'nada.jewelry', 'nada.kaufen', 'nada.kim', 'nada.kitchen', 'nada.land',
  'nada.lawyer', 'nada.lease', 'nada.legal', 'nada.life', 'nada.lighting',
  'nada.limited', 'nada.limo', 'nada.link', 'nada.live', 'nada.lol', 'nada.love',
  'nada.ltd', 'nada.luxury', 'nada.maison', 'nada.management', 'nada.market',
  'nada.marketing', 'nada.mba', 'nada.media', 'nada.memorial', 'nada.men',
  'nada.moda', 'nada.moe', 'nada.mom', 'nada.money', 'nada.mortgage', 'nada.moscow',
  'nada.motorcycles', 'nada.nagoya', 'nada.name', 'nada.network', 'nada.news',
  'nada.ninja', 'nada.ooo', 'nada.org', 'nada.partners', 'nada.parts', 'nada.party',
  'nada.pets', 'nada.photo', 'nada.photography', 'nada.photos', 'nada.pics',
  'nada.pictures', 'nada.pink', 'nada.pizza', 'nada.place', 'nada.plumbing',
  'nada.plus', 'nada.poker', 'nada.porn', 'nada.press', 'nada.pro',
  'nada.productions', 'nada.promo', 'nada.properties', 'nada.property',
  'nada.publishing', 'nada.qpon', 'nada.racing', 'nada.realtor', 'nada.realty',
  'nada.recipes', 'nada.red', 'nada.rehab', 'nada.reisen', 'nada.rent',
  'nada.rentals', 'nada.repair', 'nada.report', 'nada.republican', 'nada.restaurant',
  'nada.review', 'nada.reviews', 'nada.rip', 'nada.rocks', 'nada.rodeo', 'nada.ru',
  'nada.run', 'nada.sale', 'nada.salon', 'nada.sarl', 'nada.school', 'nada.schule',
  'nada.science', 'nada.security', 'nada.services', 'nada.sex', 'nada.sexy',
  'nada.shoes', 'nada.shopping', 'nada.show', 'nada.singles', 'nada.site', 'nada.ski',
  'nada.soccer', 'nada.social', 'nada.software', 'nada.solar', 'nada.solutions',
  'nada.space', 'nada.storage', 'nada.store', 'nada.stream', 'nada.studio',
  'nada.study', 'nada.style', 'nada.sucks', 'nada.supplies', 'nada.supply',
  'nada.support', 'nada.surf', 'nada.surgery', 'nada.systems', 'nada.tattoo',
  'nada.tax', 'nada.taxi', 'nada.team', 'nada.tech', 'nada.technology', 'nada.tel',
  'nada.tennis', 'nada.theater', 'nada.theatre', 'nada.tickets', 'nada.tienda',
  'nada.tips', 'nada.tires', 'nada.today', 'nada.tokyo', 'nada.tools', 'nada.top',
  'nada.tours', 'nada.town', 'nada.toys', 'nada.trade', 'nada.training',
  'nada.travel', 'nada.tube', 'nada.uno', 'nada.vacations', 'nada.vegas',
  'nada.ventures', 'nada.vet', 'nada.viajes', 'nada.video', 'nada.villas', 'nada.vin',
  'nada.vip', 'nada.vision', 'nada.vodka', 'nada.vote', 'nada.voting', 'nada.voyage',
  'nada.watch', 'nada.webcam', 'nada.website', 'nada.wedding', 'nada.wiki',
  'nada.win', 'nada.wine', 'nada.work', 'nada.works', 'nada.world', 'nada.wtf',
  'nada.xyz', 'nada.yoga', 'nada.yokohama', 'nada.zone',
  'pokemail.net',
  'sharklasers.com',
  'spam4.me', 'spamgourmet.com', 'spamgourmet.net', 'spamgourmet.org',
  'temp-mail.com', 'temp-mail.net', 'temp-mail.org', 'temp-mail.io', 'temp-mail.de',
  'temp-mail.ru',
  'tempail.com', 'tempail.net', 'tempail.org',
  'tempinbox.com', 'tempinbox.net', 'tempinbox.org',
  'throwaway.email', 'throwawaymail.com',
  'trashmail.com', 'trashmail.net', 'trashmail.org', 'trashmail.de', 'trashmail.at',
  'trashmail.me', 'trashmail.io',
  'yopmail.com', 'yopmail.net', 'yopmail.fr',
])

// Lista pública mantida pela comunidade, atualizada com frequência.
const DEFAULT_LIST_URL = 'https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/master/disposable_email_blocklist.conf'
const DEFAULT_TTL_MS = 24 * 60 * 60_000
const FETCH_TIMEOUT_MS = 5000

let remoteDomains: Set<string> | null = null
let remoteFetchedAt = 0
let remoteInflight: Promise<void> | null = null

export type DisposableListOptions = {
  fetchImpl?: typeof fetch
  url?: string
  ttlMs?: number
  force?: boolean
}

/** Converte o arquivo `.conf` (um domínio por linha, com `#` para comentários). */
export function parseDisposableDomainList(text: string): Set<string> {
  const domains = new Set<string>()
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim().toLowerCase()
    if (!line || line.startsWith('#')) continue
    const domain = line.replace(/\.+$/, '')
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) domains.add(domain)
  }
  return domains
}

function listSettings(options: DisposableListOptions) {
  let url = options.url ?? ''
  let ttlMs = options.ttlMs ?? 0

  if (!url || !ttlMs) {
    try {
      const config = useRuntimeConfig()
      if (!url) url = String(config.disposableEmailListUrl ?? '')
      if (!ttlMs) ttlMs = Number(config.disposableEmailListTtlHours ?? 0) * 60 * 60_000
    }
    catch {
      // Fora do contexto Nitro (testes/scripts): usa os padrões.
    }
  }

  return {
    url: url.trim() || DEFAULT_LIST_URL,
    ttlMs: Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : DEFAULT_TTL_MS,
    fetchImpl: options.fetchImpl ?? fetch,
  }
}

async function downloadList(options: DisposableListOptions): Promise<void> {
  const { url, ttlMs, fetchImpl } = listSettings(options)
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const parsed = parseDisposableDomainList(await response.text())
    if (parsed.size === 0) throw new Error('lista vazia')

    remoteDomains = parsed
    remoteFetchedAt = Date.now()
  }
  catch (cause) {
    // Mantém a última lista boa (ou o fallback embutido) e tenta de novo depois.
    console.error('[disposable-email] falha ao atualizar a lista remota:', cause)
    remoteFetchedAt = Date.now() - ttlMs + Math.min(ttlMs, 5 * 60_000)
  }
}

/**
 * Nos testes não saímos para a rede: a lista embutida cobre o que é exercitado
 * e nenhum caso deve depender da disponibilidade do GitHub.
 */
function offlineInTests(options: DisposableListOptions): boolean {
  if (options.fetchImpl || options.url) return false
  return process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST)
}

/**
 * Garante que a lista remota esteja carregada/atualizada. Nunca lança: se o
 * download falhar, a lista embutida continua valendo.
 */
export async function ensureDisposableDomains(options: DisposableListOptions = {}): Promise<void> {
  if (offlineInTests(options)) return

  const { ttlMs } = listSettings(options)
  if (!options.force && remoteDomains && Date.now() - remoteFetchedAt < ttlMs) return
  if (remoteInflight) return remoteInflight

  remoteInflight = downloadList(options).finally(() => {
    remoteInflight = null
  })
  return remoteInflight
}

/** Domínios conhecidos agora (embutidos + remotos). Usado nos testes. */
export function knownDisposableDomains(): Set<string> {
  if (!remoteDomains) return DISPOSABLE_DOMAINS
  return new Set([...DISPOSABLE_DOMAINS, ...remoteDomains])
}

/** Descarta o cache remoto. Usado nos testes. */
export function resetDisposableDomainCache(): void {
  remoteDomains = null
  remoteFetchedAt = 0
  remoteInflight = null
}

/**
 * Devolve o domínio descartável correspondente ao e-mail (o próprio domínio
 * ou um pai dele), ou `null` quando o endereço não é descartável.
 */
export function disposableEmailDomain(email: string): string | null {
  const at = email.lastIndexOf('@')
  if (at < 0) return null

  let candidate = email.slice(at + 1).trim().toLowerCase().replace(/\.+$/, '')
  while (candidate) {
    if (DISPOSABLE_DOMAINS.has(candidate)) return candidate
    if (remoteDomains?.has(candidate)) return candidate
    const dot = candidate.indexOf('.')
    if (dot < 0) break
    candidate = candidate.slice(dot + 1)
  }
  return null
}

export function isDisposableEmail(email: string): boolean {
  return disposableEmailDomain(email) !== null
}
