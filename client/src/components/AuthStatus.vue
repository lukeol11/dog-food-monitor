<script setup lang="ts">
import { signOut } from 'firebase/auth'
import { RouterLink, useRouter } from 'vue-router'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { auth } from '@/firebase'
import { useAccountStore } from '@/stores/account'

const user = useCurrentUser()
const account = useAccountStore()
const router = useRouter()

async function logOut() {
  await signOut(auth)
  account.$reset()
  await router.push('/login')
}
</script>

<template>
  <span v-if="user">
    {{ user.email }}
    <button type="button" @click="logOut">Sign out</button>
  </span>
  <RouterLink v-else to="/login">Sign in</RouterLink>
</template>
