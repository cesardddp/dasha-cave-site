// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  app: {
    head: {
      // O site é escuro por padrão; a classe `dark` faz os componentes do
      // Nuxt UI usarem a paleta escura em vez da clara.
      htmlAttrs: { lang: 'pt-BR', class: 'dark' },
      title: 'Dasha Cave', // default fallback title
      
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'robots', content: 'index, follow' },
        { name: 'author', content: 'Dasha Cave' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Dasha Cave' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'theme-color', content: '#0f9959' },
        { name: 'msapplication-TileColor', content: '#0f9959' },
        { name: 'apple-mobile-web-app-title', content: 'Dasha Cave' },
      ],
      link: [
        { rel: 'icon', type: 'image/png', href: '/favicon-32x32.png', sizes: '32x32' },
        { rel: 'icon', type: 'image/png', href: '/favicon-16x16.png', sizes: '16x16' },
        { rel: 'shortcut icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png', sizes: '180x180' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ]
    },
  },
  runtimeConfig: {
    databasePath: '.data/blog.sqlite',
    booksDatabasePath: '.data/books.sqlite',
    adminUserIds: '',
    // Servidor SMTP. Sem host, os e-mails vão para o console.
    smtpHost: '',
    smtpPort: '587',
    smtpUser: '',
    smtpPass: '',
    mailFrom: '',
    // Com 'true', o e-mail é só impresso no console e o SMTP é ignorado.
    mailConsole: '',
    // Cloudflare Turnstile. Vazio (padrão) = só exige o token quando há
    // turnstileSecretKey. 'false' desliga de vez; 'true' reativa e passa a
    // exigir as chaves mesmo em dev.
    turnstileEnabled: '',
    turnstileSecretKey: '',
    // Validação de MX no cadastro: 'auto' (padrão) valida; 'false' desliga.
    emailMxValidation: '',
    // Origem da blocklist de e-mails descartáveis e intervalo de atualização.
    disposableEmailListUrl: '',
    disposableEmailListTtlHours: '24',
    public: {
      // Base usada para montar os links enviados por e-mail.
      siteUrl: '',
    },
  },
  modules: ['@nuxt/ui', '@nuxt/fonts', '@nuxt/image', '@nuxt/icon', 'nuxt-auth-utils', 'nuxt-og-image'],
  site: {
    url: 'https://dashacave.com.br',
    name: 'Dasha Cave',
    multiTenancy: [
      {
        hosts: ['test.dashacave.com.br'],
        config: {
          url: 'https://test.dashacave.com.br',
        },
      },
    ],
  },
  // Fontes usadas pelo card de compartilhamento. `global: true` injeta o
  // @font-face no <head> e garante que o nuxt-og-image consiga baixar o arquivo.
  fonts: {
    families: [
      { name: 'UnifrakturMaguntia', provider: 'google', global: true },
      { name: 'Courier Prime', provider: 'google', weights: [400, 700], global: true },
    ],
  },
  ogImage: {
    // O padrão do módulo é 1200x600 PNG; redes sociais pedem 1200x630.
    defaults: {
      width: 1200,
      height: 630,
      extension: 'jpg',
    },
    // Copia os arquivos de fonte para o bundle: a imagem Docker não tem fontes.
    bundleFonts: true,
  },
  routeRules: {
    // 301 permanente: o endereço antigo da home agora é o blog.
    '/': { redirect: { to: '/blog', statusCode: 301 } },
  },
  nitro: {
    compressPublicAssets: { gzip: true },
  },
})
