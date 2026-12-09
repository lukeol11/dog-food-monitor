import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { client } from '@/client/client.gen'
import type { TrackerDto } from '@/client'
import { flushPromises, mount } from '@vue/test-utils'
import TrackerControls from '../components/TrackerControls.vue'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const tracker = (capabilities: string[]) => ({ hwId: 'TRACKER1', capabilities }) as TrackerDto

function serve(respond: () => Response = () => new Response(null, { status: 204 })) {
  const fetchMock = vi.fn<(request: Request) => Promise<Response>>(() => Promise.resolve(respond()))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function sentBody(request: Request) {
  return [request.method, new URL(request.url).pathname, await request.clone().json()]
}

describe('TrackerControls', () => {
  beforeEach(() => {
    client.setConfig({ baseUrl: 'http://localhost/api' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows only the controls the tracker supports', () => {
    expect(
      mount(TrackerControls, { props: { tracker: tracker(['LED', 'BUZZER']) } }).text(),
    ).toContain('Light off')
    expect(
      mount(TrackerControls, { props: { tracker: tracker(['LED']) } })
        .find('.buzzer')
        .exists(),
    ).toBe(false)
    expect(
      mount(TrackerControls, { props: { tracker: tracker(['LT']) } })
        .find('button')
        .exists(),
    ).toBe(false)
  })

  it.each([
    ['light', 'LED', 'Light'],
    ['buzzer', 'BUZZER', 'Buzzer'],
  ])('switches the %s on and off', async (control, capability, label) => {
    const fetchMock = serve()
    const wrapper = mount(TrackerControls, { props: { tracker: tracker([capability]) } })
    const button = () => wrapper.find(`.${control}`)

    await button().trigger('click')
    await flushPromises()
    expect(button().text()).toBe(`${label} on`)
    expect(button().attributes('aria-pressed')).toBe('true')

    await button().trigger('click')
    await flushPromises()
    expect(button().text()).toBe(`${label} off`)

    expect(await Promise.all(fetchMock.mock.calls.map(([request]) => sentBody(request)))).toEqual([
      ['PUT', `/api/trackers/TRACKER1/${control}`, { on: true }],
      ['PUT', `/api/trackers/TRACKER1/${control}`, { on: false }],
    ])
  })

  it('keeps the button as it was and shows the error when the command fails', async () => {
    serve(() => json({ message: 'Tracker TRACKER1 has no light' }, 400))
    const wrapper = mount(TrackerControls, { props: { tracker: tracker(['LED']) } })

    await wrapper.find('.light').trigger('click')
    await flushPromises()

    expect(wrapper.find('.light').text()).toBe('Light off')
    expect(wrapper.find('[role="alert"]').text()).toBe(
      "Couldn't switch it: Tracker TRACKER1 has no light",
    )
  })
})
