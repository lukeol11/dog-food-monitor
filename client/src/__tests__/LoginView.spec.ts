import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { signInWithEmailAndPassword, type UserCredential } from 'firebase/auth'
import { createRouter, createMemoryHistory } from 'vue-router'
import LoginView from '../views/LoginView.vue'

vi.mock('@/firebase', () => ({ auth: { name: 'test-auth' } }))
vi.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: vi.fn<typeof import('firebase/auth').signInWithEmailAndPassword>(),
}))

const signIn = vi.mocked(signInWithEmailAndPassword)

async function mountAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<p>home</p>' } },
      { path: '/pets', component: { template: '<p>pets</p>' } },
      { path: '/login', component: LoginView },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(LoginView, { global: { plugins: [router] } })
  return { wrapper, router }
}

async function submit(wrapper: Awaited<ReturnType<typeof mountAt>>['wrapper']) {
  await wrapper.find('input[type="email"]').setValue('jane@example.com')
  await wrapper.find('input[type="password"]').setValue('secret-password')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('LoginView', () => {
  beforeEach(() => {
    signIn.mockReset()
  })

  it('signs in with Firebase and goes home', async () => {
    signIn.mockResolvedValue({} as UserCredential)
    const { wrapper, router } = await mountAt('/login')

    await submit(wrapper)

    expect(signIn).toHaveBeenCalledWith(
      { name: 'test-auth' },
      'jane@example.com',
      'secret-password',
    )
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('returns to the page in ?redirect after signing in', async () => {
    signIn.mockResolvedValue({} as UserCredential)
    const { wrapper, router } = await mountAt('/login?redirect=/pets')

    await submit(wrapper)

    expect(router.currentRoute.value.path).toBe('/pets')
  })

  it('shows a generic error when sign-in fails', async () => {
    signIn.mockRejectedValue(new Error('auth/user-not-found'))
    const { wrapper, router } = await mountAt('/login')

    await submit(wrapper)

    expect(wrapper.find('[role="alert"]').text()).toBe('Incorrect email or password')
    expect(router.currentRoute.value.path).toBe('/login')
  })
})
