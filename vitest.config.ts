import { defineVitestProject } from '@nuxt/test-utils/config'

export default defineVitestProject({
  test: {
    globals: true,
    environment: 'nuxt',
    include: ['test/**/*.test.ts'],
    // Testes de banco/HTTP rodam no projeto de vitest.e2e.config.ts: eles
    // precisam de um SQLite real, o que o ambiente `nuxt` não oferece.
    exclude: ['test/**/*.http.test.ts', 'test/**/*.db.test.ts'],
    environmentOptions: {
      nuxt: {
        mock: { intersectionObserver: true },
        // O @nuxt/test-utils desliga o SSR, e o nuxt-og-image aborta o setup
        // nesse caso. Desligamos o módulo nos testes: os auto-imports
        // continuam registrados (como no-ops), sem emitir meta og:image.
        overrides: { ogImage: { enabled: false } },
      },
    },
  },
})
