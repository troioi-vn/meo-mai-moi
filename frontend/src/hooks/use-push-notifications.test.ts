import { act, renderHook, waitFor } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { AllTheProviders } from '@/testing/providers'
import { server } from '@/testing/mocks/server'
import { usePushNotifications } from './use-push-notifications'

const { pushManager } = vi.hoisted(() => ({
  pushManager: { getSubscription: vi.fn(), subscribe: vi.fn() },
}))

vi.mock('@/lib/web-push', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/web-push')>()),
  getServiceWorkerRegistration: () => Promise.resolve({ pushManager }),
}))

const subscription = {
  toJSON: () => ({ endpoint: 'https://push.test/1', keys: { p256dh: 'p', auth: 'a' } }),
}

// jsdom's DOMException is not an Error, unlike the one browsers throw.
const browserError = (name: string) => Object.assign(new Error('push service 0x8007'), { name })

describe('usePushNotifications', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'AAAA')
    vi.stubGlobal('PushManager', vi.fn())
    // "default" keeps the silent auto-subscribe out of the way.
    vi.stubGlobal('Notification', { permission: 'default' })
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: new EventTarget(),
    })
    pushManager.getSubscription.mockResolvedValue(null)
    pushManager.subscribe.mockResolvedValue(subscription)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const subscribe = async () => {
    const { result } = renderHook(() => usePushNotifications(), { wrapper: AllTheProviders })
    await waitFor(() => {
      expect(result.current.pushStatus).toBe('disabled')
    })
    await act(() => result.current.subscribeDevice())
    return result.current.pushError
  }

  const respondWith = (status: number, message: string) => {
    server.use(
      http.post('http://localhost:3000/api/push-subscriptions', () =>
        HttpResponse.json({ success: false, data: null, message }, { status })
      )
    )
  }

  it('keeps the reason the server gives for rejecting the subscription', async () => {
    respondWith(422, 'This device is already registered.')
    expect(await subscribe()).toBe('This device is already registered.')
  })

  it('hides server internals', async () => {
    respondWith(500, 'SQLSTATE[08006]')
    expect(await subscribe()).toBe('Failed to register push subscription with the server.')
  })

  it('explains a browser refusal it recognizes', async () => {
    pushManager.subscribe.mockRejectedValue(browserError('NotAllowedError'))
    expect(await subscribe()).toBe('Permission to show notifications was denied.')
  })

  it('does not show the text of an unknown browser exception', async () => {
    pushManager.subscribe.mockRejectedValue(browserError('DataError'))
    expect(await subscribe()).toBe('Failed to enable device notifications.')
  })
})
