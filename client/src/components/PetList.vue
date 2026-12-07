<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { fetchPetsOverview, type PetsOverview } from '@/api/pets'
import type { PetDto } from '@/client'
import TrackerDetails from './TrackerDetails.vue'

const overview = ref<PetsOverview>()
const error = ref<string>()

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
        <li v-for="{ pet, tracker } in overview.pets" :key="pet.id" class="pet">
          <h3>{{ pet.name }}</h3>
          <p>{{ describe(pet) }}</p>
          <TrackerDetails v-if="tracker" :summary="tracker" />
          <p v-else>Tracker {{ pet.trackerId }} not found</p>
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
          </li>
        </ul>
      </template>
    </template>
  </section>
</template>

<style scoped>
ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  gap: 1rem;
  padding: 0;
  list-style: none;
}

li {
  padding: 1rem;
  border: 1px solid #d1d5db;
  border-radius: 0.5rem;
}

h3 {
  margin: 0;
}
</style>
