<script setup lang="ts">
import type { TrackerSummary } from '@/api/pets'

defineProps<{ summary: TrackerSummary }>()

const humanize = (value: string) => value.toLowerCase().replaceAll('_', ' ')
</script>

<template>
  <dl class="tracker">
    <dt>Tracker</dt>
    <dd>{{ summary.tracker.hwId }} ({{ summary.tracker.modelNumber }})</dd>
    <dt>Status</dt>
    <dd>{{ humanize(summary.tracker.state) }}</dd>
    <dt>Battery</dt>
    <dd>
      <template v-if="summary.batteryLevel !== null">{{ summary.batteryLevel }}%</template>
      <template v-else>{{ humanize(summary.tracker.batteryState) }}</template>
      <template v-if="summary.tracker.chargingState === 'CHARGING'"> · charging</template>
    </dd>
    <dt>Power mode</dt>
    <dd>{{ humanize(summary.tracker.powerMode) }}</dd>
  </dl>
</template>

<style scoped>
.tracker {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.25rem 1rem;
  margin: 0;
}

dd {
  margin: 0;
}
</style>
