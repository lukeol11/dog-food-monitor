<script setup lang="ts">
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import AuthStatus from './components/AuthStatus.vue'
import HealthIndicator from './components/HealthIndicator.vue'
import { useAccountStore } from './stores/account'

const account = useAccountStore()
const router = useRouter()
const route = useRoute()

function retry() {
  void router.replace({ path: route.fullPath, force: true })
}
</script>

<template>
  <nav>
    <RouterLink to="/">Home</RouterLink>
    <HealthIndicator />
    <AuthStatus />
  </nav>
  <main>
    <p v-if="account.loadError" role="alert">
      Couldn't load your account: {{ account.loadError }}
      <button type="button" @click="retry">Try again</button>
    </p>
    <RouterView v-else />
  </main>
</template>
