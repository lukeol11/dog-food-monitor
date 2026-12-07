import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import { connectTractiveAccount, registerUser, ApiError } from '@/api/account'
import { useAccountStore } from '@/stores/account'
import SetupView from '../views/SetupView.vue'

vi.mock('@/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/composables/useCurrentUser', () => ({
  useCurrentUser: () => ref({ email: 'jane@example.com', displayName: 'Jane Doe' }),
}))
vi.mock('@/api/account', async (importOriginal) => ({
  ApiError: (await importOriginal<typeof import('@/api/account')>()).ApiError,
  fetchUser: vi.fn<typeof import('@/api/account').fetchUser>(),
  fetchTractiveAccount: vi.fn<typeof import('@/api/account').fetchTractiveAccount>(),
  registerUser: vi.fn<typeof import('@/api/account').registerUser>(),
  connectTractiveAccount: vi.fn<typeof import('@/api/account').connectTractiveAccount>(),
}))

const user = {
  id: 'u1',
  firebaseUid: 'firebase-1',
  email: 'jane@example.com',
  name: 'Jane',
  timezone: 'Europe/Dublin',
  createdAt: '2026-12-01T00:00:00.000Z',
}
const tractive = { connected: true, email: 'dog@example.com', sessionExpiresAt: null }

async function mountSetup() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<p>home</p>' } },
      { path: '/pets', component: { template: '<p>pets</p>' } },
      { path: '/setup', component: SetupView },
    ],
  })
  await router.push('/setup?redirect=/pets')
  await router.isReady()
  return { wrapper: mount(SetupView, { global: { plugins: [router] } }), router }
}

describe('SetupView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(registerUser).mockReset().mockResolvedValue(user)
    vi.mocked(connectTractiveAccount).mockReset().mockResolvedValue(tractive)
  })

  it('creates the user, connects Tractive, then continues to the redirect', async () => {
    const { wrapper, router } = await mountSetup()

    expect(wrapper.find<HTMLInputElement>('input[name="name"]').element.value).toBe('Jane Doe')
    await wrapper.find('input[name="name"]').setValue('Jane')
    await wrapper.find('select[name="timezone"]').setValue('Europe/Dublin')
    await wrapper.find('input[name="tractive-email"]').setValue('dog@example.com')
    await wrapper.find('input[name="tractive-password"]').setValue('tractive-secret')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(registerUser).toHaveBeenCalledWith({ name: 'Jane', timezone: 'Europe/Dublin' })
    expect(connectTractiveAccount).toHaveBeenCalledWith({
      email: 'dog@example.com',
      password: 'tractive-secret',
    })
    expect(router.currentRoute.value.path).toBe('/pets')
  })

  it('only asks for Tractive details once the user exists', async () => {
    useAccountStore().user = user
    const { wrapper } = await mountSetup()

    expect(wrapper.find('input[name="name"]').exists()).toBe(false)
    await wrapper.find('input[name="tractive-password"]').setValue('tractive-secret')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(registerUser).not.toHaveBeenCalled()
    expect(connectTractiveAccount).toHaveBeenCalled()
  })

  it('shows the error and stays on setup when Tractive rejects the login', async () => {
    vi.mocked(connectTractiveAccount).mockRejectedValue(
      new ApiError('Tractive rejected the email or password', 400),
    )
    const { wrapper, router } = await mountSetup()

    await wrapper.find('input[name="tractive-password"]').setValue('wrong')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toBe('Tractive rejected the email or password')
    expect(router.currentRoute.value.path).toBe('/setup')
    expect(wrapper.find('input[name="name"]').exists()).toBe(false)
  })
})
