import {
  petsControllerList,
  trackersControllerGetHardware,
  trackersControllerList,
  type PetDto,
  type TrackerDto,
} from '@/client'
import { unwrap } from './request'

export interface TrackerSummary {
  tracker: TrackerDto
  batteryLevel: number | null
}

export interface PetWithTracker {
  pet: PetDto
  tracker: TrackerSummary | null
}

export interface PetsOverview {
  pets: PetWithTracker[]
  unassignedTrackers: TrackerSummary[]
}

async function fetchBatteryLevel(trackerId: string): Promise<number | null> {
  try {
    return unwrap(await trackersControllerGetHardware({ path: { id: trackerId } })).batteryLevel
  } catch {
    return null
  }
}

export async function fetchPetsOverview(): Promise<PetsOverview> {
  const [pets, trackers] = await Promise.all([
    petsControllerList().then(unwrap),
    trackersControllerList().then(unwrap),
  ])
  const summaries = new Map(
    await Promise.all(
      trackers.map(
        async (tracker) =>
          [tracker.hwId, { tracker, batteryLevel: await fetchBatteryLevel(tracker.hwId) }] as const,
      ),
    ),
  )
  const worn = new Set(pets.map((pet) => pet.trackerId))
  return {
    pets: pets.map((pet) => ({ pet, tracker: summaries.get(pet.trackerId) ?? null })),
    unassignedTrackers: [...summaries.values()].filter(({ tracker }) => !worn.has(tracker.hwId)),
  }
}
