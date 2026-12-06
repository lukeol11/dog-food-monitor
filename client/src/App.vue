<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
import AuthStatus from './components/AuthStatus.vue'
</script>

<template>
  <nav>
    <RouterLink to="/health">Health</RouterLink>
    <AuthStatus />
  </nav>
  <main>
    <RouterView />
  </main>
</template>
