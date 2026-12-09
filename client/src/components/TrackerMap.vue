<script setup lang="ts">
import {
  CircleMarker,
  DivIcon,
  LatLngBounds,
  Map,
  Marker,
  Polyline,
  TileLayer,
  type LatLngTuple,
} from 'leaflet'
import 'leaflet/styles.css'
import dayjs from 'dayjs'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { fetchLocationHistory, fetchPetImageUrl } from '@/api/pets'
import type { PositionDto } from '@/client'

const props = defineProps<{ trackerId: string; petId: string; petName: string }>()

const OLDEST: RGB = [158, 197, 244]
const NEWEST: RGB = [13, 58, 117]
const SURFACE = '#ffffff'
const PET_MARKER_SIZE = 40

type RGB = [number, number, number]

const segments = ref<PositionDto[][]>()
const petImageUrl = ref<string | null>(null)
const error = ref<string>()
const container = ref<HTMLElement>()
let map: Map | undefined

const positions = computed(() => segments.value?.flat() ?? [])
const latest = computed(() => positions.value.at(-1))

const toLatLng = (position: PositionDto) => position.latlong as LatLngTuple
const timeLabel = (position: PositionDto) => dayjs(position.time).format('ddd HH:mm')

const toHex = (rgb: RGB) =>
  `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
const colorAt = (fraction: number) =>
  toHex(OLDEST.map((start, i) => start + (NEWEST[i]! - start) * fraction) as RGB)
const gradient = `linear-gradient(to right, ${toHex(OLDEST)}, ${toHex(NEWEST)})`

function ageFraction(position: PositionDto, first: PositionDto, last: PositionDto): number {
  const span = dayjs(last.time).diff(first.time)
  return span > 0 ? dayjs(position.time).diff(first.time) / span : 1
}

function latestMarker(position: PositionDto) {
  if (!petImageUrl.value) {
    return new CircleMarker(toLatLng(position), {
      radius: 7,
      color: SURFACE,
      weight: 2,
      fillColor: toHex(NEWEST),
      fillOpacity: 1,
    })
  }
  const image = document.createElement('img')
  image.src = petImageUrl.value
  image.alt = props.petName
  Object.assign(image.style, {
    boxSizing: 'border-box',
    width: '100%',
    height: '100%',
    border: `2px solid ${SURFACE}`,
    borderRadius: '50%',
    objectFit: 'cover',
    boxShadow: '0 1px 4px rgb(0 0 0 / 40%)',
  })
  return new Marker(toLatLng(position), {
    icon: new DivIcon({
      html: image,
      className: 'pet-marker',
      iconSize: [PET_MARKER_SIZE, PET_MARKER_SIZE],
      iconAnchor: [PET_MARKER_SIZE / 2, PET_MARKER_SIZE / 2],
    }),
  })
}

function draw(element: HTMLElement) {
  map = new Map(element)
  new TileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map)

  const first = positions.value[0]!
  const last = latest.value!

  for (const segment of segments.value ?? []) {
    for (let i = 1; i < segment.length; i++) {
      const from = segment[i - 1]!
      const to = segment[i]!
      new Polyline([toLatLng(from), toLatLng(to)], {
        color: colorAt(ageFraction(to, first, last)),
        weight: 4,
        lineCap: 'round',
      }).addTo(map)
    }
  }

  new CircleMarker(toLatLng(first), {
    radius: 5,
    color: SURFACE,
    weight: 2,
    fillColor: toHex(OLDEST),
    fillOpacity: 1,
  })
    .bindTooltip(`Start · ${timeLabel(first)}`)
    .addTo(map)
  latestMarker(last)
    .bindTooltip(`Latest · ${timeLabel(last)}`)
    .addTo(map)

  map.fitBounds(new LatLngBounds(positions.value.map(toLatLng)), { padding: [16, 16], maxZoom: 17 })
}

onMounted(async () => {
  try {
    ;[segments.value, petImageUrl.value] = await Promise.all([
      fetchLocationHistory(props.trackerId),
      fetchPetImageUrl(props.petId),
    ])
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
    return
  }
  await nextTick()
  if (container.value && positions.value.length) draw(container.value)
})

onBeforeUnmount(() => {
  map?.remove()
  if (petImageUrl.value) URL.revokeObjectURL(petImageUrl.value)
})
</script>

<template>
  <figure class="tracker-map">
    <figcaption>Last 24 hours</figcaption>
    <p v-if="error" class="note">Couldn't load location history: {{ error }}</p>
    <p v-else-if="!segments">Loading location history…</p>
    <p v-else-if="!positions.length" class="note">No locations in the last 24 hours.</p>
    <template v-else>
      <div
        ref="container"
        class="map"
        role="img"
        :aria-label="`Route of ${positions.length} locations from the last 24 hours`"
      />
      <div class="legend" aria-hidden="true">
        <span>Older</span>
        <span class="ramp" :style="{ background: gradient }" />
        <span>Newer</span>
      </div>
      <p v-if="latest" class="note">
        {{ positions.length }} locations · last seen {{ timeLabel(latest) }}
      </p>
    </template>
  </figure>
</template>

<style scoped>
.tracker-map {
  margin: 1rem 0 0;
}

figcaption {
  margin-bottom: 0.25rem;
  font-weight: 600;
}

.map {
  height: 16rem;
  border-radius: 0.5rem;
}

.legend {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.25rem;
  font-size: 0.875rem;
  color: #6b7280;
}

.ramp {
  width: 6rem;
  height: 0.5rem;
  border-radius: 0.25rem;
}

.note {
  margin: 0.25rem 0 0;
  color: #6b7280;
}
</style>
