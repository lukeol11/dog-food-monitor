import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { client } from '@/client/client.gen'
import { flushPromises, mount } from '@vue/test-utils'
import HealthIndicator from '../components/HealthIndicator.vue'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function mountWith(response: () => Promise<Response>) {
  const fetchMock = vi.fn<(request: Request) => Promise<Response>>(response)
  vi.stubGlobal('fetch', fetchMock)
  const wrapper = mount(HealthIndicator)
  await flushPromises()
  return { wrapper, fetchMock, dot: wrapper.find('[role="status"]') }
}

describe('HealthIndicator', () => {
  beforeEach(() => {
    client.setConfig({ baseUrl: 'http://localhost/api' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('is green when every dependency is up', async () => {
    const { dot, fetchMock } = await mountWith(() =>
      Promise.resolve(json({ status: 'ok', details: { database: { status: 'up' } } })),
    )

    expect(new URL(fetchMock.mock.calls[0]![0].url).pathname).toBe('/api/health/dependencies')
    expect(dot.classes()).toContain('up')
    expect(dot.attributes('title')).toBe('All systems up')
  })

  it('is red and names the failing dependencies from a 503', async () => {
    const { dot } = await mountWith(() =>
      Promise.resolve(
        json(
          {
            status: 'error',
            details: { database: { status: 'up' }, 'tractive-aps-api': { status: 'down' } },
          },
          503,
        ),
      ),
    )

    expect(dot.classes()).toContain('down')
    expect(dot.attributes('title')).toBe('Down: tractive-aps-api')
  })

  it('is red when the server is unreachable', async () => {
    const { dot } = await mountWith(() => Promise.reject(new TypeError('Failed to fetch')))

    expect(dot.classes()).toContain('down')
    expect(dot.attributes('title')).toBe('Server unreachable')
  })

  it('checks again every minute', async () => {
    vi.useFakeTimers()
    const { fetchMock } = await mountWith(() =>
      Promise.resolve(json({ status: 'ok', details: {} })),
    )

    await vi.advanceTimersByTimeAsync(60_000)

    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
