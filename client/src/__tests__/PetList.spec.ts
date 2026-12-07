import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { client } from '@/client/client.gen'
import { flushPromises, mount } from '@vue/test-utils'
import PetList from '../components/PetList.vue'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const pet = {
  id: 'p1',
  trackerId: 'TRACKER1',
  name: 'Rex',
  petType: 'DOG',
  gender: 'F',
  birthday: null,
  weightGrams: 12000,
  neutered: true,
  dailyActiveMinutesGoal: 60,
}

const tracker = (hwId: string) => ({
  hwId,
  modelNumber: 'TG6A',
  state: 'OPERATIONAL',
  powerMode: 'BALANCED',
  batteryState: 'FULL',
  chargingState: 'NOT_CHARGING',
})

function serve(routes: Record<string, () => Response>) {
  const fetchMock = vi.fn<(request: Request) => Promise<Response>>((request) => {
    const route = routes[new URL(request.url).pathname]
    return Promise.resolve(route ? route() : json({ message: 'Not found' }, 404))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function mountList() {
  const wrapper = mount(PetList)
  await flushPromises()
  return wrapper
}

describe('PetList', () => {
  beforeEach(() => {
    client.setConfig({ baseUrl: 'http://localhost/api' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows each pet with the tracker it wears and its battery level', async () => {
    serve({
      '/api/pets': () => json([pet]),
      '/api/trackers': () => json([tracker('TRACKER1')]),
      '/api/trackers/TRACKER1/hardware': () => json({ batteryLevel: 87 }),
    })

    const card = (await mountList()).find('.pet')

    expect(card.find('h3').text()).toBe('Rex')
    expect(card.text()).toContain('dog · female · 12 kg')
    expect(card.text()).toContain('TRACKER1 (TG6A)')
    expect(card.text()).toContain('87%')
  })

  it('falls back to the battery state when hardware details are unavailable', async () => {
    serve({
      '/api/pets': () => json([pet]),
      '/api/trackers': () => json([tracker('TRACKER1')]),
      '/api/trackers/TRACKER1/hardware': () => json({ message: 'Tractive request failed' }, 502),
    })

    const battery = (await mountList()).findAll('.pet dd')[2]!

    expect(battery.text()).toBe('full')
  })

  it('lists trackers that no pet is wearing separately', async () => {
    serve({
      '/api/pets': () => json([pet]),
      '/api/trackers': () => json([tracker('TRACKER1'), tracker('SPARE')]),
    })

    const spare = (await mountList()).findAll('.unassigned-tracker')

    expect(spare).toHaveLength(1)
    expect(spare[0]!.text()).toContain('SPARE')
  })

  it('shows the server error when pets cannot be loaded', async () => {
    serve({
      '/api/pets': () => json({ message: 'No Tractive account connected' }, 409),
      '/api/trackers': () => json([]),
    })

    expect((await mountList()).find('[role="alert"]').text()).toBe(
      "Couldn't load your pets: No Tractive account connected",
    )
  })
})
