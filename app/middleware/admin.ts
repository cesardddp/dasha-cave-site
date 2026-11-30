// Porta de entrada única das áreas administrativas: reaproveita o login do blog
// em vez de repetir uma tela de autenticação dentro de cada página.
export default defineNuxtRouteMiddleware(async (to) => {
  const { loggedIn, user, fetch: refreshSession } = useUserSession()

  if (!loggedIn.value) {
    // useRequestFetch encaminha o cookie de sessão também durante o SSR.
    const requestFetch = useRequestFetch()
    await requestFetch('/api/auth/me').catch(() => null)
    await refreshSession()
  }

  if (!loggedIn.value) {
    return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
  }

  if (user.value?.role !== 'admin') {
    return navigateTo('/blog')
  }
})
