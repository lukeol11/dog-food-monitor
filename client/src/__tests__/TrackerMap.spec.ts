import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { client } from '@/client/client.gen'
import { flushPromises, mount } from '@vue/test-utils'
import TrackerMap from '../components/TrackerMap.vue'

interface Layer {
  addTo: (map: unknown) => Layer
  bindTooltip: (content: string) => Layer
}

interface LeafletMap {
  fitBounds: (...args: unknown[]) => void
  remove: () => void
}

const leaflet = vi.hoisted(() => {
  const layer = () =>
    vi.fn<(...args: unknown[]) => Layer>(function () {
      const instance: Layer = {
        addTo: vi.fn<Layer['addTo']>(() => instance),
        bindTooltip: vi.fn<Layer['bindTooltip']>(() => instance),
      }
      return instance
    })
  return {
    Map: vi.fn<(...args: unknown[]) => LeafletMap>(function () {
      return { fitBounds: vi.fn<LeafletMap['fitBounds']>(), remove: vi.fn<LeafletMap['remove']>() }
    }),
    TileLayer: layer(),
    Polyline: layer(),
    CircleMarker: layer(),
    LatLngBounds: vi.fn<(...args: unknown[]) => void>(function () {}),
  }
})

vi.mock('leaflet', () => leaflet)
vi.mock('leaflet/styles.css', () => ({}))

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const position = (time: string, latlong: [number, number]) => ({
  time,
  latlong,
  alt: 60,
  speed: null,
  course: null,
  posUncertainty: 30,
  sensorUsed: 'GPS',
})

async function mountMap(response: Response) {
  const fetchMock = vi.fn<(request: Request) => Promise<Response>>(() => Promise.resolve(response))
  vi.stubGlobal('fetch', fetchMock)
  const wrapper = mount(TrackerMap, { props: { trackerId: 'TRACKER1' }, attachTo: document.body })
  await flushPromises()
  return { wrapper, fetchMock }
}

describe('TrackerMap', () => {
  beforeEach(() => {
    client.setConfig({ baseUrl: 'http://localhost/api' })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('requests the last 24 hours of locations', async () => {
    const { fetchMock } = await mountMap(json([]))

    const url = new URL(fetchMock.mock.calls[0]![0].url)
    expect(url.pathname).toBe('/api/trackers/TRACKER1/location/history')
    expect(url.searchParams.get('from')).toBe('2026-12-08T12:00:00.000Z')
    expect(url.searchParams.get('to')).toBe('2026-12-09T12:00:00.000Z')
  })

  it('draws each segment as a line with start and latest markers', async () => {
    const { wrapper } = await mountMap(
      json([
        [
          position('2026-12-09T08:00:00.000Z', [53.34, -6.26]),
          position('2026-12-09T08:10:00.000Z', [53.35, -6.25]),
        ],
        [position('2026-12-09T11:30:00.000Z', [53.36, -6.24])],
      ]),
    )

    expect(leaflet.Map).toHaveBeenCalledTimes(1)
    expect(leaflet.Polyline).toHaveBeenCalledTimes(1)
    expect(leaflet.Polyline.mock.calls[0]![0]).toEqual([
      [53.34, -6.26],
      [53.35, -6.25],
    ])
    expect(leaflet.CircleMarker.mock.calls.map(([point]) => point)).toEqual([
      [53.34, -6.26],
      [53.36, -6.24],
    ])
    expect(wrapper.text()).toContain('3 locations')
    wrapper.unmount()
  })

  it('colors the route from light (oldest) to dark (newest)', async () => {
    const { wrapper } = await mountMap(
      json([
        [
          position('2026-12-09T08:00:00.000Z', [53.34, -6.26]),
          position('2026-12-09T09:00:00.000Z', [53.35, -6.25]),
          position('2026-12-09T10:00:00.000Z', [53.36, -6.24]),
        ],
      ]),
    )

    const colors = leaflet.Polyline.mock.calls.map(
      ([, options]) => (options as { color: string }).color,
    )
    expect(colors).toEqual(['#5680b5', '#0d3a75'])
    wrapper.unmount()
  })

  it('removes the map when unmounted', async () => {
    const { wrapper } = await mountMap(
      json([[position('2026-12-09T08:00:00.000Z', [53.34, -6.26])]]),
    )
    const map = leaflet.Map.mock.results[0]!.value
    wrapper.unmount()
    expect(map.remove).toHaveBeenCalled()
  })

  it('says so when there are no locations', async () => {
    const { wrapper } = await mountMap(json([]))
    expect(wrapper.text()).toContain('No locations in the last 24 hours')
    expect(leaflet.Map).not.toHaveBeenCalled()
  })

  it('shows the error when the history cannot be loaded', async () => {
    const { wrapper } = await mountMap(json({ message: 'Tracker TRACKER1 not found' }, 404))
    expect(wrapper.text()).toContain("Couldn't load location history: Tracker TRACKER1 not found")
  })
})
