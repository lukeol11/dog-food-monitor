import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { client } from '@/client/client.gen'
import { flushPromises, mount } from '@vue/test-utils'
import HealthView from '../views/HealthView.vue'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const live = { status: 'ok', info: {}, error: {}, details: {} }

function stubServer(dependencies: unknown, dependenciesStatus = 200) {
  const fetchMock = vi.fn<(request: Request) => Promise<Response>>((request) =>
    Promise.resolve(
      request.url.endsWith('/live') ? json(live) : json(dependencies, dependenciesStatus),
    ),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const requestedPaths = (fetchMock: ReturnType<typeof stubServer>) =>
  fetchMock.mock.calls.map(([request]) => new URL(request.url).pathname)

describe('HealthView', () => {
  beforeEach(() => {
    client.setConfig({ baseUrl: 'http://localhost/api' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the server and each dependency as up', async () => {
    const fetchMock = stubServer({
      status: 'ok',
      details: {
        'tractive-graph-api': { status: 'up', responseTime: 120 },
        'tractive-aps-api': { status: 'up', responseTime: 95, cachedResponse: true },
      },
    })

    const wrapper = mount(HealthView)
    await flushPromises()

    expect(requestedPaths(fetchMock).sort()).toEqual([
      '/api/health/dependencies',
      '/api/health/live',
    ])
    expect(wrapper.text()).toContain('Server: up')
    const rows = wrapper.findAll('tbody tr').map((row) => row.text())
    expect(rows).toEqual([
      expect.stringMatching(/tractive-graph-api\s*up\s*120 ms/),
      expect.stringMatching(/tractive-aps-api\s*up\s*95 ms\s*\(cached\)/),
    ])
  })

  it('shows a failing dependency from a 503 response', async () => {
    stubServer(
      {
        status: 'error',
        details: {
          'tractive-graph-api': { status: 'up', responseTime: 120 },
          'tractive-aps-api': { status: 'down', message: 'Timeout', responseTime: 3000 },
        },
      },
      503,
    )

    const wrapper = mount(HealthView)
    await flushPromises()

    expect(wrapper.text()).toContain('Server: up')
    expect(wrapper.find('tbody tr:nth-child(2) .status').classes()).toContain('down')
    expect(wrapper.text()).toContain('Timeout')
  })

  it('shows the server as unreachable when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    const wrapper = mount(HealthView)
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toBe('Server unreachable: Failed to fetch')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('treats a non-JSON response (e.g. proxy error page) as unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(new Response('<html>', { status: 502, statusText: 'Bad Gateway' })),
      ),
    )

    const wrapper = mount(HealthView)
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toContain('Server returned 502 Bad Gateway')
  })

  it('checks again when Refresh is clicked', async () => {
    const fetchMock = stubServer({ status: 'ok', details: {} })

    const wrapper = mount(HealthView)
    await flushPromises()
    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(4)
  })
})
