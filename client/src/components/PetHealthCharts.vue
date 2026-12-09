<script setup lang="ts">
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from 'chart.js'
import dayjs from 'dayjs'
import { computed, onMounted, ref } from 'vue'
import { Bar, Chart } from 'vue-chartjs'
import { fetchHealthHistory } from '@/api/pets'
import type { PetHealthDto } from '@/client'

ChartJS.register(
  BarController,
  BarElement,
  CategoryScale,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
)

const props = defineProps<{ petId: string }>()

const COLORS = {
  series1: '#257de0',
  series2: '#f47230',
  series3: '#00b894',
  reference: '#6b7280',
  grid: '#e5e7eb',
  text: '#374151',
  surface: '#ffffff',
}

const days = ref<PetHealthDto[]>()
const error = ref<string>()

onMounted(async () => {
  try {
    days.value = await fetchHealthHistory(props.petId)
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  }
})

const dayLabel = (date: string) => dayjs(date).format('ddd D')

const latest = computed(() => days.value?.at(-1))

const baseOptions = (yTitle: string, stacked = false) =>
  ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'bottom', labels: { color: COLORS.text, boxWidth: 12 } },
    },
    scales: {
      x: { stacked, grid: { display: false }, ticks: { color: COLORS.text } },
      y: {
        stacked,
        beginAtZero: true,
        grid: { color: COLORS.grid },
        border: { display: false },
        ticks: { color: COLORS.text },
        title: { display: true, text: yTitle, color: COLORS.text },
      },
    },
  }) satisfies ChartOptions<'bar'>

const barStyle = { borderRadius: 4, maxBarThickness: 24 }

const activityData = computed<ChartData<'bar' | 'line'>>(() => ({
  labels: days.value?.map((day) => dayLabel(day.date)) ?? [],
  datasets: [
    {
      type: 'bar',
      label: 'Active minutes',
      data: days.value?.map((day) => day.activeMinutes) ?? [],
      backgroundColor: COLORS.series1,
      ...barStyle,
    },
    {
      type: 'line',
      label: 'Goal',
      data: days.value?.map((day) => day.activeMinutesGoal) ?? [],
      borderColor: COLORS.reference,
      borderWidth: 2,
      borderDash: [6, 4],
      pointRadius: 0,
      stepped: 'middle',
    },
  ],
}))

const sleepData = computed<ChartData<'bar'>>(() => {
  const stack = (label: string, color: string, value: (day: PetHealthDto) => number) => ({
    label,
    data: days.value?.map((day) => Math.round(value(day) / 6) / 10) ?? [],
    backgroundColor: color,
    borderColor: COLORS.surface,
    borderWidth: { top: 2 },
    borderSkipped: false,
    ...barStyle,
  })
  return {
    labels: days.value?.map((day) => dayLabel(day.date)) ?? [],
    datasets: [
      stack('Night sleep', COLORS.series1, (day) => day.nightSleepMinutes),
      stack('Day sleep', COLORS.series2, (day) => day.daySleepMinutes),
      stack('Calm', COLORS.series3, (day) => day.calmMinutes),
    ],
  }
})

const hourlyData = computed<ChartData<'bar'>>(() => ({
  labels: Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0')),
  datasets: [
    {
      label: 'Active',
      data: latest.value?.hourlyActiveMinutes ?? [],
      backgroundColor: COLORS.series1,
      ...barStyle,
    },
    {
      label: 'Very active',
      data: latest.value?.hourlyVeryActiveMinutes ?? [],
      backgroundColor: COLORS.series2,
      ...barStyle,
    },
  ],
}))

const activityOptions = baseOptions('Minutes') as ChartOptions<'bar' | 'line'>
const sleepOptions = baseOptions('Hours', true)
const hourlyOptions = baseOptions('Minutes')
</script>

<template>
  <section class="health-charts">
    <p v-if="error" class="note">Couldn't load health history: {{ error }}</p>
    <p v-else-if="!days">Loading health history…</p>
    <p v-else-if="!days.length" class="note">
      No saved health data yet. It's saved every hour, at 55 minutes past.
    </p>
    <template v-else>
      <figure>
        <figcaption>Daily activity</figcaption>
        <div class="chart">
          <Chart
            type="bar"
            :data="activityData"
            :options="activityOptions"
            aria-label="Active minutes per day against the daily goal"
            role="img"
          />
        </div>
      </figure>
      <figure>
        <figcaption>Sleep and rest</figcaption>
        <div class="chart">
          <Bar
            :data="sleepData"
            :options="sleepOptions"
            aria-label="Hours of night sleep, day sleep and calm per day"
            role="img"
          />
        </div>
      </figure>
      <figure v-if="latest">
        <figcaption>Activity by hour · {{ dayLabel(latest.date) }}</figcaption>
        <div class="chart">
          <Bar
            :data="hourlyData"
            :options="hourlyOptions"
            aria-label="Active and very active minutes in each hour"
            role="img"
          />
        </div>
      </figure>
    </template>
  </section>
</template>

<style scoped>
.health-charts {
  display: grid;
  gap: 1rem;
  margin-top: 1rem;
}

figure {
  margin: 0;
}

figcaption {
  margin-bottom: 0.25rem;
  font-weight: 600;
}

.chart {
  position: relative;
  height: 12rem;
}

.note {
  color: #6b7280;
}
</style>
