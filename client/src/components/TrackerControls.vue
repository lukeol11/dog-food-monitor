<script setup lang="ts">
import { computed, ref } from 'vue'
import { setTrackerControl, type TrackerControl } from '@/api/pets'
import type { TrackerDto } from '@/client'

const props = defineProps<{ tracker: TrackerDto }>()

const CONTROLS = {
  light: { label: 'Light', capability: 'LED' },
  buzzer: { label: 'Buzzer', capability: 'BUZZER' },
} satisfies Record<TrackerControl, { label: string; capability: string }>

const active = ref<Record<TrackerControl, boolean>>({ light: false, buzzer: false })
const pending = ref<TrackerControl>()
const error = ref<string>()

const available = computed(() =>
  (Object.keys(CONTROLS) as TrackerControl[]).filter((control) =>
    props.tracker.capabilities.includes(CONTROLS[control].capability),
  ),
)

async function toggle(control: TrackerControl) {
  const on = !active.value[control]
  pending.value = control
  error.value = undefined
  try {
    await setTrackerControl(props.tracker.hwId, control, on)
    active.value[control] = on
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  } finally {
    pending.value = undefined
  }
}
</script>

<template>
  <div v-if="available.length" class="tracker-controls">
    <button
      v-for="control in available"
      :key="control"
      type="button"
      :class="control"
      :aria-pressed="active[control]"
      :disabled="pending !== undefined"
      @click="toggle(control)"
    >
      {{ CONTROLS[control].label }} {{ active[control] ? 'on' : 'off' }}
    </button>
    <p v-if="error" role="alert">Couldn't switch it: {{ error }}</p>
  </div>
</template>

<style scoped>
.tracker-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

button[aria-pressed='true'] {
  background: #0d3a75;
  color: #ffffff;
}

p {
  flex-basis: 100%;
  margin: 0;
}
</style>
