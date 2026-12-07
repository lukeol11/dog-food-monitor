<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
import AuthStatus from './components/AuthStatus.vue'
import HealthIndicator from './components/HealthIndicator.vue'
</script>

<template>
  <nav>
    <RouterLink to="/">Home</RouterLink>
    <HealthIndicator />
    <AuthStatus />
  </nav>
  <main>
    <RouterView />
  </main>
</template>
