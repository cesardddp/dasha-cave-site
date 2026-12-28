import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { ref } from 'vue'

import LoginPage from '~/pages/login.vue'

// Seam 3 (componente): a entrada social foi desligada apenas na interface.
// O endpoint /auth/google continua existindo no servidor.
const session = {
  loggedIn: ref(false),
  user: ref<{ name: string } | null>(null),
  fetch: vi.fn(),
}

mockNuxtImport('useUserSession', () => () => session)

async function mountLogin() {
  return mountSuspended(LoginPage, { route: '/login' })
}

describe('página de login', () => {
  beforeEach(() => {
    session.loggedIn.value = false
    session.user.value = null
  })

  it('não oferece a entrada com Google na interface', async () => {
    const wrapper = await mountLogin()

    expect(wrapper.find('.auth-page__google').exists()).toBe(false)
    expect(wrapper.html().toLowerCase()).not.toContain('google')
  })

  it('mantém a entrada por e-mail e senha', async () => {
    const wrapper = await mountLogin()

    const inputs = wrapper.findAll('input')
    expect(inputs.some(input => input.attributes('type') === 'email')).toBe(true)
    expect(inputs.some(input => input.attributes('type') === 'password')).toBe(true)
    expect(wrapper.find('button[type="submit"]').text()).toBe('Entrar')
  })

  it('explica a falha quando o Google devolve erro na URL', async () => {
    const wrapper = await mountSuspended(LoginPage, { route: '/login?error=google' })

    await vi.waitFor(() => {
      expect(wrapper.find('.auth-page__error').text())
        .toBe('Não foi possível entrar com o Google. Tente novamente.')
    })
  })
})
