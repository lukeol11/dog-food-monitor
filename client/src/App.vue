<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
</script>

<template>
  <nav>
    <RouterLink to="/health">Health</RouterLink>
  </nav>
  <main>
    <RouterView />
  </main>
</template>
