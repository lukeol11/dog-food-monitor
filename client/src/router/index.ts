import { createRouter, createWebHistory, type RouteLocationNormalized } from 'vue-router'
import { auth } from '@/firebase'
import { useAccountStore } from '@/stores/account'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
      meta: { requiresAuth: true },
    },
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue') },
    {
      path: '/setup',
      name: 'setup',
      component: () => import('@/views/SetupView.vue'),
      meta: { requiresAuth: true },
    },
  ],
})

export async function accountGuard(to: RouteLocationNormalized) {
  if (to.name === 'login' && auth.currentUser) {
    return typeof to.query.redirect === 'string' ? to.query.redirect : { name: 'home' }
  }
  if (!to.meta.requiresAuth) return true
  if (!auth.currentUser) return { name: 'login', query: { redirect: to.fullPath } }

  const account = useAccountStore()
  if (!account.loaded) await account.load()
  if (account.loadError) return true

  if (account.needsSetup && to.name !== 'setup') {
    return { name: 'setup', query: { redirect: to.fullPath } }
  }
  if (!account.needsSetup && to.name === 'setup') return { name: 'home' }
  return true
}

router.beforeEach(accountGuard)

export default router
