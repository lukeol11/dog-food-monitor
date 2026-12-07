<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { fetchHealth } from '@/api/health'
import type { TerminusHealthCheckResult } from '@/client'

const result = ref<TerminusHealthCheckResult>()
const unreachable = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

async function check() {
  try {
    result.value = await fetchHealth()
    unreachable.value = false
  } catch {
    result.value = undefined
    unreachable.value = true
  }
}

const healthy = computed(() => result.value?.status === 'ok')
const label = computed(() => {
  if (unreachable.value) return 'Server unreachable'
  if (!result.value) return 'Checking health…'
  if (healthy.value) return 'All systems up'
  const down = Object.entries(result.value.details)
    .filter(([, indicator]) => indicator.status !== 'up')
    .map(([name]) => name)
  return `Down: ${down.join(', ')}`
})

onMounted(() => {
  void check()
  timer = setInterval(check, 60_000)
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <span
    class="health-indicator"
    :class="{ up: healthy, down: result || unreachable ? !healthy : false }"
    role="status"
    :title="label"
    :aria-label="label"
  />
</template>

<style scoped>
.health-indicator {
  display: inline-block;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 50%;
  background: #9ca3af;
}

.up {
  background: #16a34a;
}

.down {
  background: #dc2626;
}
</style>
