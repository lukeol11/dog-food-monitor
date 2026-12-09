<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { fetchPetsOverview, syncLatest, type PetsOverview, type PetWithTracker } from '@/api/pets'
import type { PetDto } from '@/client'
import PetHealthCharts from './PetHealthCharts.vue'
import TrackerControls from './TrackerControls.vue'
import TrackerDetails from './TrackerDetails.vue'
import TrackerMap from './TrackerMap.vue'

const overview = ref<PetsOverview>()
const error = ref<string>()
const refreshing = ref<Record<string, boolean>>({})
const refreshErrors = ref<Record<string, string>>({})
const refreshCounts = ref<Record<string, number>>({})

async function refresh({ pet, tracker }: PetWithTracker) {
  refreshing.value[pet.id] = true
  delete refreshErrors.value[pet.id]
  try {
    await syncLatest(pet.id, tracker?.tracker.hwId ?? null)
  } catch (err) {
    refreshErrors.value[pet.id] = err instanceof Error ? err.message : String(err)
  } finally {
    refreshing.value[pet.id] = false
    refreshCounts.value[pet.id] = (refreshCounts.value[pet.id] ?? 0) + 1
  }
}

const describe = (pet: PetDto) =>
  [
    pet.petType.toLowerCase(),
    pet.gender === 'F' ? 'female' : pet.gender === 'M' ? 'male' : undefined,
    pet.weightGrams !== null ? `${pet.weightGrams / 1000} kg` : undefined,
  ]
    .filter(Boolean)
    .join(' · ')

onMounted(async () => {
  try {
    overview.value = await fetchPetsOverview()
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  }
})
</script>

<template>
  <section class="pets">
    <h2>Your pets</h2>
    <p v-if="error" role="alert">Couldn't load your pets: {{ error }}</p>
    <p v-else-if="!overview">Loading pets…</p>
    <template v-else>
      <p v-if="!overview.pets.length">No pets on your Tractive account yet.</p>
      <ul v-else>
        <li v-for="item in overview.pets" :key="item.pet.id" class="pet">
          <header>
            <h3>{{ item.pet.name }}</h3>
            <button
              type="button"
              class="refresh"
              :disabled="refreshing[item.pet.id]"
              @click="refresh(item)"
            >
              {{ refreshing[item.pet.id] ? 'Refreshing…' : 'Refresh' }}
            </button>
          </header>
          <p v-if="refreshErrors[item.pet.id]" role="alert">
            Couldn't refresh: {{ refreshErrors[item.pet.id] }}
          </p>
          <p>{{ describe(item.pet) }}</p>
          <template v-if="item.tracker">
            <TrackerDetails :summary="item.tracker" />
            <TrackerControls :tracker="item.tracker.tracker" />
            <TrackerMap
              :key="`map-${refreshCounts[item.pet.id] ?? 0}`"
              :tracker-id="item.tracker.tracker.hwId"
              :pet-id="item.pet.id"
              :pet-name="item.pet.name"
            />
          </template>
          <p v-else>Tracker {{ item.pet.trackerId }} not found</p>
          <PetHealthCharts
            :key="`health-${refreshCounts[item.pet.id] ?? 0}`"
            :pet-id="item.pet.id"
          />
        </li>
      </ul>

      <template v-if="overview.unassignedTrackers.length">
        <h2>Unassigned trackers</h2>
        <ul>
          <li
            v-for="summary in overview.unassignedTrackers"
            :key="summary.tracker.hwId"
            class="unassigned-tracker"
          >
            <TrackerDetails :summary="summary" />
            <TrackerControls :tracker="summary.tracker" />
          </li>
        </ul>
      </template>
    </template>
  </section>
</template>

<style scoped>
ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr));
  gap: 1rem;
  padding: 0;
  list-style: none;
}

li {
  padding: 1rem;
  border: 1px solid #d1d5db;
  border-radius: 0.5rem;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

h3 {
  margin: 0;
}
</style>
