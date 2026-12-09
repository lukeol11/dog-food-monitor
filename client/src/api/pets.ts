import {
  petsControllerGetHealthHistory,
  petsControllerList,
  trackersControllerGetHardware,
  trackersControllerGetPositionHistory,
  trackersControllerList,
  weatherControllerGetAtTracker,
  type PetDto,
  type PetHealthDto,
  type PositionDto,
  type TrackerDto,
  type WeatherDto,
} from '@/client'
import dayjs from 'dayjs'
import { unwrap } from './request'

export interface TrackerSummary {
  tracker: TrackerDto
  batteryLevel: number | null
  weather: WeatherDto | null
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

async function fetchWeather(trackerId: string): Promise<WeatherDto | null> {
  try {
    return unwrap(await weatherControllerGetAtTracker({ path: { id: trackerId } }))
  } catch {
    return null
  }
}

async function fetchTrackerSummary(tracker: TrackerDto): Promise<TrackerSummary> {
  const [batteryLevel, weather] = await Promise.all([
    fetchBatteryLevel(tracker.hwId),
    fetchWeather(tracker.hwId),
  ])
  return { tracker, batteryLevel, weather }
}

export async function fetchPetsOverview(): Promise<PetsOverview> {
  const [pets, trackers] = await Promise.all([
    petsControllerList().then(unwrap),
    trackersControllerList().then(unwrap),
  ])
  const summaries = new Map(
    await Promise.all(
      trackers.map(async (tracker) => [tracker.hwId, await fetchTrackerSummary(tracker)] as const),
    ),
  )
  const worn = new Set(pets.map((pet) => pet.trackerId))
  return {
    pets: pets.map((pet) => ({ pet, tracker: summaries.get(pet.trackerId) ?? null })),
    unassignedTrackers: [...summaries.values()].filter(({ tracker }) => !worn.has(tracker.hwId)),
  }
}

export async function fetchHealthHistory(petId: string): Promise<PetHealthDto[]> {
  return unwrap(await petsControllerGetHealthHistory({ path: { id: petId } }))
}

export async function fetchLocationHistory(
  trackerId: string,
  hours = 24,
): Promise<PositionDto[][]> {
  const to = dayjs()
  const from = to.subtract(hours, 'hour')
  return unwrap(
    await trackersControllerGetPositionHistory({
      path: { id: trackerId },
      query: { from: from.toISOString(), to: to.toISOString() },
    }),
  )
}
