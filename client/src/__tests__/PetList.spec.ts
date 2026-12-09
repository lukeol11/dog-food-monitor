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
  capabilities: [],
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

  it('shows the current weather at the tracker', async () => {
    serve({
      '/api/pets': () => json([pet]),
      '/api/trackers': () => json([tracker('TRACKER1')]),
      '/api/trackers/TRACKER1/weather': () =>
        json({ temperatureC: 8.4, feelsLikeC: 5.6, description: 'light rain', icon: '10d' }),
    })

    const weather = (await mountList()).find('.pet .weather')

    expect(weather.text()).toContain('8�C � light rain')
    expect(weather.text()).toContain('feels like 6�C')
    expect(weather.find('img').attributes('src')).toBe(
      'https://openweathermap.org/img/wn/10d@2x.png',
    )
  })

  it('leaves out the weather when it is unavailable', async () => {
    serve({
      '/api/pets': () => json([pet]),
      '/api/trackers': () => json([tracker('TRACKER1')]),
      '/api/trackers/TRACKER1/weather': () =>
        json({ message: 'Weather is not configured on this server' }, 503),
    })

    const card = (await mountList()).find('.pet')

    expect(card.find('.weather').exists()).toBe(false)
    expect(card.text()).not.toContain('Weather')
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

  it('refreshes the pet’s location and health, then reloads them', async () => {
    const fetchMock = serve({
      '/api/pets': () => json([pet]),
      '/api/trackers': () => json([tracker('TRACKER1')]),
      '/api/pets/p1/health/sync': () => new Response(null, { status: 204 }),
      '/api/trackers/TRACKER1/location/sync': () => new Response(null, { status: 204 }),
      '/api/pets/p1/health/history': () => json([]),
      '/api/trackers/TRACKER1/location/history': () => json([]),
    })
    const wrapper = await mountList()
    const requests = (path: string) =>
      fetchMock.mock.calls.filter(([request]) => new URL(request.url).pathname === path)
    const historyBefore = requests('/api/pets/p1/health/history').length

    await wrapper.find('.pet .refresh').trigger('click')
    await flushPromises()

    expect(requests('/api/pets/p1/health/sync').map(([request]) => request.method)).toEqual([
      'POST',
    ])
    expect(requests('/api/trackers/TRACKER1/location/sync').map(([r]) => r.method)).toEqual([
      'POST',
    ])
    expect(requests('/api/pets/p1/health/history').length).toBeGreaterThan(historyBefore)
    expect(wrapper.find('.pet .refresh').text()).toBe('Refresh')
  })

  it('shows the error when refreshing fails', async () => {
    serve({
      '/api/pets': () => json([pet]),
      '/api/trackers': () => json([tracker('TRACKER1')]),
      '/api/pets/p1/health/sync': () => json({ message: 'Tractive request failed' }, 502),
      '/api/trackers/TRACKER1/location/sync': () => new Response(null, { status: 204 }),
    })
    const wrapper = await mountList()

    await wrapper.find('.pet .refresh').trigger('click')
    await flushPromises()

    expect(wrapper.find('.pet [role="alert"]').text()).toBe(
      "Couldn't refresh: Tractive request failed",
    )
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
