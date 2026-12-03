// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  app: {
    head: {
      htmlAttrs: { lang: 'pt-BR' },
      title: 'Dasha Cave', // default fallback title
      
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'robots', content: 'index, follow' },
        { name: 'author', content: 'Dasha Cave' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Dasha Cave' },
        { name: 'twitter:card', content: 'summary_large_image' }
      ],
      link: [
        { rel: 'icon', type: 'image/png', href: '/favicon.ico', sizes: '96x96' },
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
