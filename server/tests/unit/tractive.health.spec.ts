import { FetchHealthIndicator, HealthIndicatorService } from '@nestjs/terminus'
import { TractiveHealthIndicator } from '../../src/health/tractive.health.js'
import {
  TRACTIVE_APS_URL,
  TRACTIVE_GRAPH_URL,
} from '../../src/api-clients/tractive/tractive-http.js'

describe('TractiveHealthIndicator', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  let indicator: TractiveHealthIndicator

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    indicator = new TractiveHealthIndicator(new FetchHealthIndicator(new HealthIndicatorService()))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    [
      'graph API',
      () => indicator.checkGraphApi(),
      'tractive-graph-api',
      `${TRACTIVE_GRAPH_URL}/`,
      404,
    ],
    [
      'APS API',
      () => indicator.checkApsApi(),
      'tractive-aps-api',
      `${TRACTIVE_APS_URL}/health`,
      401,
    ],
  ])(
    'reports the %s as up when it answers with a non-5xx status',
    async (_, check, key, url, status) => {
      fetchMock.mockResolvedValue(new Response(null, { status }))

      const result = await check()

      expect(result[key as keyof typeof result]).toMatchObject({ status: 'up' })
      expect(fetchMock).toHaveBeenCalledWith(url, expect.objectContaining({ method: 'HEAD' }))
    },
  )

  it('reports down on a 5xx', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }))

    const result = await indicator.checkGraphApi()

    expect(result['tractive-graph-api']).toMatchObject({ status: 'down', statusCode: 503 })
  })

  it('reports down when Tractive is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))

    const result = await indicator.checkApsApi()

    expect(result['tractive-aps-api']).toMatchObject({ status: 'down' })
  })

  it('checks each API independently', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(new Response(null, { status: url.startsWith(TRACTIVE_APS_URL) ? 502 : 404 })),
    )

    const [graph, aps] = await Promise.all([indicator.checkGraphApi(), indicator.checkApsApi()])

    expect(graph['tractive-graph-api']).toMatchObject({ status: 'up' })
    expect(aps['tractive-aps-api']).toMatchObject({ status: 'down', statusCode: 502 })
  })

  it('caches results so frequent health probes do not hit Tractive every time', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }))

    await indicator.checkGraphApi()
    const second = await indicator.checkGraphApi()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(second['tractive-graph-api']).toMatchObject({ status: 'up', cachedResponse: true })
  })
})
