import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

vi.mock('@/pwa', () => ({
  setNeedsRefreshCallback: vi.fn(),
  triggerAppUpdate: vi.fn(),
  setUpdateReloadGuard: vi.fn(),
}))

import { usePwaUpdate } from './use-pwa-update'
import { setNeedsRefreshCallback, triggerAppUpdate } from '@/pwa'
import { createAppUpdateHarness } from '@/testing/app-update-harness'

function registeredCallback() {
  const callback = vi.mocked(setNeedsRefreshCallback).mock.calls[0]?.[0]
  if (typeof callback !== 'function') throw new Error('Refresh callback not registered')
  return callback
}

describe('usePwaUpdate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('registers and unregisters callback', () => {
    const { Wrapper } = createAppUpdateHarness()
    const { unmount } = renderHook(
      () => {
        usePwaUpdate()
      },
      { wrapper: Wrapper }
    )

    expect(setNeedsRefreshCallback).toHaveBeenCalledWith(expect.any(Function))

    unmount()

    expect(setNeedsRefreshCallback).toHaveBeenCalledWith(null)
  })

  it('applies a waiting service worker on the next navigation, not at once', () => {
    const { Wrapper, navigate } = createAppUpdateHarness()
    renderHook(
      () => {
        usePwaUpdate()
      },
      { wrapper: Wrapper }
    )

    act(() => {
      registeredCallback()()
    })

    expect(triggerAppUpdate).not.toHaveBeenCalled()

    act(() => {
      navigate('/pets')
    })

    expect(triggerAppUpdate).toHaveBeenCalledOnce()
  })
})
