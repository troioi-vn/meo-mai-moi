import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

vi.mock('@/api/axios', () => ({
  setVersionMismatchHandler: vi.fn(),
}))

vi.mock('@/pwa', () => ({
  triggerAppUpdate: vi.fn(),
  setUpdateReloadGuard: vi.fn(),
}))

import { useVersionCheck } from './use-version-check'
import { setVersionMismatchHandler } from '@/api/axios'
import { triggerAppUpdate } from '@/pwa'
import { createAppUpdateHarness } from '@/testing/app-update-harness'

function registeredHandler() {
  const handler = vi.mocked(setVersionMismatchHandler).mock.calls[0]?.[0]
  if (typeof handler !== 'function') throw new Error('Mismatch handler not registered')
  return handler
}

describe('useVersionCheck', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('registers and unregisters the mismatch handler', () => {
    const { Wrapper } = createAppUpdateHarness()
    const { unmount } = renderHook(
      () => {
        useVersionCheck()
      },
      { wrapper: Wrapper }
    )

    expect(setVersionMismatchHandler).toHaveBeenCalledWith(expect.any(Function))

    unmount()

    expect(setVersionMismatchHandler).toHaveBeenCalledWith(null)
  })

  it('applies a version mismatch on the next navigation, not at once', () => {
    const { Wrapper, navigate } = createAppUpdateHarness()
    renderHook(
      () => {
        useVersionCheck()
      },
      { wrapper: Wrapper }
    )

    act(() => {
      registeredHandler()()
    })

    expect(triggerAppUpdate).not.toHaveBeenCalled()

    act(() => {
      navigate('/pets')
    })

    expect(triggerAppUpdate).toHaveBeenCalledOnce()
  })
})
