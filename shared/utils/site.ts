/** Origem canônica do site, usada em canonical, Open Graph e sitemap. */
export const SITE_URL = 'https://dashacave.com.br'

/** Converte um caminho interno em URL absoluta (Open Graph exige URL completa). */
export function absoluteUrl(path = '/'): string {
  if (/^https?:\/\//i.test(path)) return path
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`
}
