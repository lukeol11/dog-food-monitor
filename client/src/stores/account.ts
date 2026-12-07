import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { TractiveAccountDto, UserDto } from '@/client'
import {
  connectTractiveAccount,
  fetchTractiveAccount,
  fetchUser,
  registerUser,
} from '@/api/account'

export const useAccountStore = defineStore('account', () => {
  const user = ref<UserDto | null>(null)
  const tractive = ref<TractiveAccountDto | null>(null)
  const loaded = ref(false)
  const loadError = ref<string>()

  const needsSetup = computed(() => !user.value || !tractive.value?.connected)

  async function load() {
    loadError.value = undefined
    try {
      user.value = await fetchUser()
      tractive.value = user.value ? await fetchTractiveAccount() : null
      loaded.value = true
    } catch (err) {
      loadError.value = err instanceof Error ? err.message : String(err)
    }
  }

  async function register(details: { name: string; timezone: string }) {
    user.value = await registerUser(details)
  }

  async function connectTractive(credentials: { email: string; password: string }) {
    tractive.value = await connectTractiveAccount(credentials)
  }

  function $reset() {
    user.value = null
    tractive.value = null
    loaded.value = false
    loadError.value = undefined
  }

  return { user, tractive, loaded, loadError, needsSetup, load, register, connectTractive, $reset }
})
