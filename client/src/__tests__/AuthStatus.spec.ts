import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { signOut, type User } from 'firebase/auth'
import { ref } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import AuthStatus from '../components/AuthStatus.vue'

const currentUser = ref<Pick<User, 'email'> | null>(null)

vi.mock('@/firebase', () => ({ auth: { name: 'test-auth' } }))
vi.mock('@/composables/useCurrentUser', () => ({ useCurrentUser: () => currentUser }))
vi.mock('firebase/auth', () => ({
  signOut: vi.fn<typeof import('firebase/auth').signOut>().mockResolvedValue(undefined),
}))

async function mountStatus() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<p>home</p>' } },
      { path: '/login', component: { template: '<p>login</p>' } },
    ],
  })
  await router.push('/')
  await router.isReady()
  return { wrapper: mount(AuthStatus, { global: { plugins: [router] } }), router }
}

describe('AuthStatus', () => {
  beforeEach(() => {
    currentUser.value = null
    vi.mocked(signOut).mockClear()
    setActivePinia(createPinia())
  })

  it('links to sign in when signed out', async () => {
    const { wrapper } = await mountStatus()
    expect(wrapper.find('a').text()).toBe('Sign in')
    expect(wrapper.find('a').attributes('href')).toBe('/login')
  })

  it('shows the email and signs out to the login page', async () => {
    currentUser.value = { email: 'jane@example.com' }
    const { wrapper, router } = await mountStatus()

    expect(wrapper.text()).toContain('jane@example.com')
    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(signOut).toHaveBeenCalledWith({ name: 'test-auth' })
    expect(router.currentRoute.value.path).toBe('/login')
  })
})
