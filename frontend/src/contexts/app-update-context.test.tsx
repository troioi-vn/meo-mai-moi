import { act, render, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const syncSnapshot = vi.hoisted(() => ({ hasActiveWork: false }))

vi.mock('@/pwa', () => ({
  triggerAppUpdate: vi.fn(),
}))

vi.mock('@/lib/sync-snapshot', () => ({
  buildSyncSnapshot: () => ({ hasActiveWork: syncSnapshot.hasActiveWork }),
}))

import { useAppUpdate, useDirtyFormState } from '@/hooks/use-app-update'
import { triggerAppUpdate } from '@/pwa'
import {
  appendBlockingDialogOverlay,
  createAppUpdateHarness,
  setVisibility,
} from '@/testing/app-update-harness'

function DirtyFormProbe({ isDirty }: { isDirty: boolean }) {
  useDirtyFormState(isDirty)
  return null
}

describe('AppUpdateProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    syncSnapshot.hasActiveWork = false
  })

  afterEach(() => {
    setVisibility('visible')
  })

  it('does not reload the page the user is looking at', () => {
    const { Wrapper } = createAppUpdateHarness()
    const { result } = renderHook(() => useAppUpdate(), { wrapper: Wrapper })

    act(() => {
      result.current.requestAppUpdate()
    })

    expect(result.current.isUpdatePending).toBe(true)
    expect(triggerAppUpdate).not.toHaveBeenCalled()
  })

  it('applies a pending update on the next in-app navigation', () => {
    const { Wrapper, navigate } = createAppUpdateHarness()
    const { result } = renderHook(() => useAppUpdate(), { wrapper: Wrapper })

    act(() => {
      result.current.requestAppUpdate()
    })
    act(() => {
      navigate('/pets')
    })

    expect(triggerAppUpdate).toHaveBeenCalledOnce()
  })

  it('applies a pending update when the app goes to the background', () => {
    const { Wrapper } = createAppUpdateHarness()
    const { result } = renderHook(() => useAppUpdate(), { wrapper: Wrapper })

    act(() => {
      result.current.requestAppUpdate()
    })
    act(() => {
      setVisibility('hidden')
    })

    expect(triggerAppUpdate).toHaveBeenCalledOnce()
  })

  it('does nothing on navigation when no update is pending', () => {
    const { Wrapper, navigate } = createAppUpdateHarness()
    renderHook(() => useAppUpdate(), { wrapper: Wrapper })

    act(() => {
      navigate('/pets')
    })

    expect(triggerAppUpdate).not.toHaveBeenCalled()
  })

  it('holds the update while a form on the current page has unsaved input', () => {
    const { Wrapper } = createAppUpdateHarness()
    const { result } = renderHook(
      () => {
        useDirtyFormState(true)
        return useAppUpdate()
      },
      { wrapper: Wrapper }
    )

    act(() => {
      result.current.requestAppUpdate()
    })
    act(() => {
      setVisibility('hidden')
    })

    expect(triggerAppUpdate).not.toHaveBeenCalled()
  })

  it('applies the update when navigating away discards the dirty form', () => {
    let requestAppUpdate: (() => void) | null = null
    const { Wrapper, navigate } = createAppUpdateHarness()

    function Controller() {
      requestAppUpdate = useAppUpdate().requestAppUpdate
      return null
    }

    function Page({ showForm }: { showForm: boolean }) {
      return (
        <Wrapper>
          <Controller />
          {showForm ? <DirtyFormProbe isDirty={true} /> : null}
        </Wrapper>
      )
    }

    const { rerender } = render(<Page showForm={true} />)

    act(() => {
      requestAppUpdate?.()
    })
    act(() => {
      rerender(<Page showForm={false} />)
      navigate('/pets')
    })

    expect(triggerAppUpdate).toHaveBeenCalledOnce()
  })

  it('holds the update while a dialog is open', () => {
    const overlay = appendBlockingDialogOverlay()
    const { Wrapper, navigate } = createAppUpdateHarness()
    const { result } = renderHook(() => useAppUpdate(), { wrapper: Wrapper })

    act(() => {
      result.current.requestAppUpdate()
    })
    act(() => {
      navigate('/pets')
    })

    expect(triggerAppUpdate).not.toHaveBeenCalled()

    overlay.remove()
    act(() => {
      navigate('/habits')
    })

    expect(triggerAppUpdate).toHaveBeenCalledOnce()
  })

  it('holds the update while offline work is waiting to sync', () => {
    syncSnapshot.hasActiveWork = true
    const { Wrapper, navigate } = createAppUpdateHarness()
    const { result } = renderHook(() => useAppUpdate(), { wrapper: Wrapper })

    act(() => {
      result.current.requestAppUpdate()
    })
    act(() => {
      navigate('/pets')
    })

    expect(triggerAppUpdate).not.toHaveBeenCalled()
  })
})
