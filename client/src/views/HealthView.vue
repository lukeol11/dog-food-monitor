<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { fetchHealth } from '@/api/health'
import type { TerminusHealthCheckResult } from '@/client'

const live = ref<TerminusHealthCheckResult>()
const dependencies = ref<TerminusHealthCheckResult>()
const error = ref<string>()
const loading = ref(false)
const checkedAt = ref<Date>()

async function refresh() {
  loading.value = true
  error.value = undefined
  try {
    ;[live.value, dependencies.value] = await Promise.all([
      fetchHealth('live'),
      fetchHealth('dependencies'),
    ])
  } catch (err) {
    live.value = undefined
    dependencies.value = undefined
    error.value = err instanceof Error ? err.message : String(err)
  } finally {
    loading.value = false
    checkedAt.value = new Date()
  }
}

onMounted(refresh)
</script>

<template>
  <section class="health">
    <header>
      <h1>Health</h1>
      <button type="button" :disabled="loading" @click="refresh">
        {{ loading ? 'Checking…' : 'Refresh' }}
      </button>
    </header>

    <p v-if="error" class="status down" role="alert">Server unreachable: {{ error }}</p>

    <template v-else-if="live && dependencies">
      <p class="status" :class="live.status === 'ok' ? 'up' : 'down'">
        Server: {{ live.status === 'ok' ? 'up' : live.status }}
      </p>

      <h2>Dependencies</h2>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Status</th>
            <th>Response time</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(indicator, name) in dependencies.details" :key="name">
            <td>{{ name }}</td>
            <td>
              <span class="status" :class="indicator.status">{{ indicator.status }}</span>
              <small v-if="indicator.message"> {{ indicator.message }}</small>
            </td>
            <td>
              <template v-if="indicator.responseTime !== undefined">
                {{ indicator.responseTime }} ms
                <small v-if="indicator.cachedResponse">(cached)</small>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </template>

    <p v-if="checkedAt" class="checked-at">Last checked {{ checkedAt.toLocaleTimeString() }}</p>
  </section>
</template>

<style scoped>
.health header {
  display: flex;
  align-items: center;
  gap: 1rem;
}

table {
  border-collapse: collapse;
}

th,
td {
  padding: 0.25rem 0.75rem;
  text-align: left;
}

.status {
  font-weight: 600;
}

.up {
  color: #15803d;
}

.degraded {
  color: #b45309;
}

.down {
  color: #b91c1c;
}

.checked-at {
  color: #6b7280;
}
</style>
