<script setup lang="ts">
import type { TrackerSummary } from '@/api/pets'

defineProps<{ summary: TrackerSummary }>()

const humanize = (value: string) => value.toLowerCase().replaceAll('_', ' ')
const degrees = (celsius: number) => `${Math.round(celsius)}�C`
const iconUrl = (icon: string) => `https://openweathermap.org/img/wn/${icon}@2x.png`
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
    <template v-if="summary.weather">
      <dt>Weather</dt>
      <dd class="weather">
        <img v-if="summary.weather.icon" :src="iconUrl(summary.weather.icon)" alt="" />
        <span>
          {{ degrees(summary.weather.temperatureC) }} � {{ summary.weather.description }}
          <small>feels like {{ degrees(summary.weather.feelsLikeC) }}</small>
        </span>
      </dd>
    </template>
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

.weather {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.weather img {
  width: 2rem;
  height: 2rem;
  margin: -0.5rem 0;
}

.weather small {
  display: block;
  color: #6b7280;
}
</style>
