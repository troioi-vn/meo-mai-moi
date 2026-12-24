import { StrictMode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { api } from '@/api/axios'
import { server } from '@/testing/mocks/server'
import { trackListingAction } from '@/lib/adoption-analytics'
import { UmamiAnalytics } from './UmamiAnalytics'

const track = vi.fn<(payload: Record<string, unknown>) => void>()
const routes = ['/', '/requests/:id', '/requests/in/:country/:city', '/login', '*'].map((path) => ({
  path,
}))

function mount(entry: string) {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[entry]}>
        <UmamiAnalytics routes={routes} />
        <Link to="/requests/809?resume=respond#questions">Listing</Link>
        <Link to="/login?redirect=/requests/809">Sign in</Link>
      </MemoryRouter>
    </StrictMode>
  )
}

beforeEach(() => {
  vi.stubEnv('PROD', true)
  vi.stubEnv('VITE_UMAMI_URL', 'https://analytics.example.org')
  vi.stubEnv('VITE_UMAMI_WEBSITE_ID', 'test-site')
  vi.stubEnv('VITE_UMAMI_DOMAINS', window.location.hostname)
  vi.stubEnv('VITE_UMAMI_LAZY_LOAD', 'false')
  track.mockReset()
  window.umami = { track }
})

afterEach(() => {
  delete window.umami
  document.querySelector('script[data-website-id="test-site"]')?.remove()
  window.history.replaceState({}, '', '/')
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

it('queues only sanitized pageviews and events while the tracker loads', () => {
  delete window.umami
  window.history.replaceState({}, '', '/vi/requests/in/vn/city?token=secret')
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://www.google.com/search?q=secret')
  vi.spyOn(document, 'title', 'get').mockReturnValue('Minnie in Nha Trang')
  mount('/requests/in/vn/city?token=secret')
  const script = document.querySelector('script[data-website-id="test-site"]')
  expect(script).toHaveAttribute('data-auto-track', 'false')
  expect(script).toHaveAttribute('referrerpolicy', 'origin')

  fireEvent.click(screen.getByText('Listing'))
  trackListingAction('adoption_listing_view', 809)
  trackListingAction('adoption_listing_view', 809)
  trackListingAction('adoption_contact_intent', 809)
  trackListingAction('adoption_contact_intent', 809)
  fireEvent.click(screen.getByText('Sign in'))
  window.umami = { track }
  script?.dispatchEvent(new Event('load'))
  script?.dispatchEvent(new Event('load'))
  const base = {
    website: 'test-site',
    hostname: window.location.hostname,
    language: navigator.language,
    screen: `${String(window.screen.width)}x${String(window.screen.height)}`,
  }
  expect(track.mock.calls.map(([hit]) => hit)).toEqual([
    { ...base, url: '/vi/requests/in/:country/:city', referrer: 'https://www.google.com' },
    { ...base, url: '/vi/requests/:id' },
    { ...base, url: '/vi/requests/:id', name: 'adoption_listing_view' },
    { ...base, url: '/vi/requests/:id', name: 'adoption_contact_intent' },
    { ...base, url: '/vi/login' },
  ])
})

it('keeps search attribution on older browsers and hides unknown paths', () => {
  const legacyUrl = class extends URL {}
  Object.defineProperty(legacyUrl, 'parse', { value: undefined })
  vi.stubGlobal('URL', legacyUrl)
  try {
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://www.google.com/search?q=secret')
    mount('/invalid/private-token?email=secret')
    expect(track).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ url: '/404', referrer: 'https://www.google.com' })
    )
  } finally {
    vi.unstubAllGlobals()
  }
})

it.each([
  'utm_source=alternativeto&utm_medium=directory&utm_campaign=software-directories',
  'utm_source=hostly&utm_medium=directory&utm_campaign=software-directories',
  'utm_source=mcp-registry&utm_medium=directory&utm_campaign=a1-mcp-registries',
])('keeps only the published campaign %s', (campaign) => {
  mount(`/?email=secret&${campaign}&utm_term=secret`)
  expect(track).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ url: `/?${campaign}` }))
})

it.each([
  '/?utm_source=hostly&utm_medium=directory&utm_campaign=a1-mcp-registries',
  '/?utm_source=hostly&utm_source=other&utm_medium=directory&utm_campaign=software-directories',
])('discards unknown or ambiguous attribution on %s', (entry) => {
  mount(entry)
  expect(track).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ url: '/' }))
})

it('counts only allowed server signals on successful writes and isolates tracker failures', async () => {
  mount('/requests/809')
  track.mockReset()
  const events = [
    'adoption_question_sent',
    'adoption_response_sent',
    'adoption_confirmed',
    'secret',
    '',
  ]
  server.use(
    http.post('http://localhost:3000/api/test-action', () =>
      HttpResponse.json(
        { success: true, data: { id: 809 } },
        {
          headers: { 'X-Adoption-Event': events.shift() ?? '' },
        }
      )
    )
  )
  track.mockImplementationOnce(() => {
    throw new Error('tracker unavailable')
  })
  for (let i = 0; i < 5; i++) {
    await expect(api.post('/test-action')).resolves.toEqual({ id: 809 })
  }
  expect(track.mock.calls.map(([hit]) => hit.name)).toEqual([
    'adoption_question_sent',
    'adoption_response_sent',
    'adoption_confirmed',
  ])
})

it('stays inert outside configured domains', () => {
  vi.stubEnv('VITE_UMAMI_DOMAINS', 'other.example')
  mount('/requests/809')
  trackListingAction('adoption_listing_view', 809)
  expect(track).not.toHaveBeenCalled()
  expect(document.querySelector('script[data-website-id="test-site"]')).toBeNull()
})
