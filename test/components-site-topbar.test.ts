import { describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { ref } from 'vue'

import SiteTopBar from '~/components/SiteTopBar.vue'

// Seam 3 (componente): barra superior discreta. O estado de sessão vem de
// useUserSession (nuxt-auth-utils), que não existe fora do servidor real —
// então substituímos o composable e controlamos apenas loggedIn/user.
type SessionUser = { name: string; role?: 'admin' | 'user' }

const session = {
  loggedIn: ref(false),
  user: ref<SessionUser | null>(null),
  fetch: vi.fn(),
}

mockNuxtImport('useUserSession', () => () => session)

describe('componente SiteTopBar', () => {
  it('mostra "Entrar" quando não há sessão', async () => {
    session.loggedIn.value = false
    session.user.value = null

    const wrapper = await mountSuspended(SiteTopBar)

    expect(wrapper.text()).toContain('Entrar')
    expect(wrapper.text()).not.toContain('Sair')
  })

  it('mostra o nome do usuário e o link de sair quando logado', async () => {
    session.loggedIn.value = true
    session.user.value = { name: 'Dasha' }

    const wrapper = await mountSuspended(SiteTopBar)

    expect(wrapper.text()).toContain('Dasha')
    expect(wrapper.text()).toContain('Sair')
    expect(wrapper.text()).not.toContain('Entrar')
  })

  it('não mostra o link de moderação para quem não é admin', async () => {
    session.loggedIn.value = true
    session.user.value = { name: 'Dasha', role: 'user' }

    const wrapper = await mountSuspended(SiteTopBar)

    expect(wrapper.find('a[href="/admin/comentarios"]').exists()).toBe(false)
  })

  it('mostra o link de moderação de comentários para administradores', async () => {
    session.loggedIn.value = true
    session.user.value = { name: 'Dasha', role: 'admin' }

    const wrapper = await mountSuspended(SiteTopBar)

    const link = wrapper.find('a[href="/admin/comentarios"]')
    expect(link.exists()).toBe(true)
    expect(link.text()).toBe('Comentários')
  })

  it('não desenha bordas nem fundo (barra discreta)', async () => {
    session.loggedIn.value = true
    session.user.value = { name: 'Dasha' }

    const wrapper = await mountSuspended(SiteTopBar)
    const nav = wrapper.find('nav')

    expect(nav.exists()).toBe(true)
    expect(nav.attributes('style') ?? '').not.toContain('border')
  })
})
