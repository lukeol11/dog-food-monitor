import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { client } from '@/client/client.gen'
import { flushPromises, mount } from '@vue/test-utils'
import App from '../App.vue'
import router from '../router'

vi.mock('@/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn<typeof import('firebase/auth').onAuthStateChanged>(),
  signOut: vi.fn<typeof import('firebase/auth').signOut>(),
}))

describe('App', () => {
  beforeEach(() => {
    client.setConfig({ baseUrl: 'http://localhost/api' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens the health page by default', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed')))

    await router.push('/')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [router] } })
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/health')
    expect(wrapper.find('h1').text()).toBe('Health')
    expect(wrapper.find('nav').text()).toContain('Sign in')
  })
})
