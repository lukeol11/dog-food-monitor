import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { client } from '@/client/client.gen'
import { flushPromises, mount } from '@vue/test-utils'
import PetHealthCharts from '../components/PetHealthCharts.vue'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const day = {
  date: '2026-12-08',
  trackerId: 'TRACKER1',
  activityDataSyncedAt: '2026-12-08T23:40:00.000Z',
  activeMinutes: 146,
  activeMinutesGoal: 60,
  hourlyActiveMinutes: Array(24).fill(2),
  hourlyVeryActiveMinutes: Array(24).fill(1),
  daySleepMinutes: 120,
  nightSleepMinutes: 540,
  calmMinutes: 180,
  barkStatus: 'NORMAL',
  restingHeartRateStatus: 'NORMAL',
  restingRespiratoryRateStatus: 'NORMAL',
  scratchStatus: 'NORMAL',
  stateTimeline: [],
  updatedAt: '2026-12-08T23:55:00.000Z',
}

async function mountCharts(response: Response) {
  const fetchMock = vi.fn<(request: Request) => Promise<Response>>(() => Promise.resolve(response))
  vi.stubGlobal('fetch', fetchMock)
  const wrapper = mount(PetHealthCharts, { props: { petId: 'p1' } })
  await flushPromises()
  return { wrapper, fetchMock }
}

describe('PetHealthCharts', () => {
  beforeEach(() => {
    client.setConfig({ baseUrl: 'http://localhost/api' })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('requests the pet’s saved health history', async () => {
    const { fetchMock } = await mountCharts(json([]))
    expect(new URL(fetchMock.mock.calls[0]![0].url).pathname).toBe('/api/pets/p1/health/history')
  })

  it('explains when nothing has been saved yet', async () => {
    const { wrapper } = await mountCharts(json([]))
    expect(wrapper.text()).toContain('No saved health data yet')
    expect(wrapper.find('canvas').exists()).toBe(false)
  })

  it('draws activity, sleep and hourly charts for saved days', async () => {
    const { wrapper } = await mountCharts(json([day]))
    expect(wrapper.findAll('figcaption').map((caption) => caption.text())).toEqual([
      'Daily activity',
      'Sleep and rest',
      expect.stringMatching(/^Activity by hour · /),
    ])
    expect(wrapper.findAll('canvas')).toHaveLength(3)
  })

  it('shows the error when the history cannot be loaded', async () => {
    const { wrapper } = await mountCharts(json({ message: 'Pet p1 not found' }, 404))
    expect(wrapper.text()).toContain("Couldn't load health history: Pet p1 not found")
  })
})
