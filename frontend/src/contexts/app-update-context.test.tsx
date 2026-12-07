import { act, render, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const syncSnapshot = vi.hoisted(() => ({ hasActiveWork: false }))

vi.mock('@/pwa', () => ({
  triggerAppUpdate: vi.fn(),
  setUpdateReloadGuard: vi.fn(),
}))

import { onlineManager } from '@tanstack/react-query'
import { useEffect } from 'react'

const inFlight = vi.hoisted(() => ({ writes: 0 }))

vi.mock('@/lib/in-flight-writes', () => ({
  getInFlightWriteCount: () => inFlight.writes,
}))

vi.mock('@/lib/sync-snapshot', () => ({
  buildSyncSnapshot: () => ({ hasActiveWork: syncSnapshot.hasActiveWork }),
}))

import { useAppUpdate, useDirtyFormState } from '@/hooks/use-app-update'
import { setUpdateReloadGuard, triggerAppUpdate } from '@/pwa'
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
    inFlight.writes = 0
  })

  afterEach(() => {
    setVisibility('visible')
    onlineManager.setOnline(true)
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
      const { requestAppUpdate: request } = useAppUpdate()
      useEffect(() => {
        requestAppUpdate = request
      }, [request])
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

  it('holds the update while the device is offline', () => {
    onlineManager.setOnline(false)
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

  it('treats an open drawer like a dialog', () => {
    const overlay = document.createElement('div')
    overlay.setAttribute('data-slot', 'drawer-overlay')
    document.body.appendChild(overlay)
    const { Wrapper, navigate } = createAppUpdateHarness()
    const { result } = renderHook(() => useAppUpdate(), { wrapper: Wrapper })

    act(() => {
      result.current.requestAppUpdate()
    })
    act(() => {
      navigate('/pets')
    })
    overlay.remove()

    expect(triggerAppUpdate).not.toHaveBeenCalled()
  })

  it('asks the same question at the reload and re-arms when it is held back', () => {
    const { Wrapper, navigate } = createAppUpdateHarness()
    const { result } = renderHook(
      ({ isDirty }: { isDirty: boolean }) => {
        useDirtyFormState(isDirty)
        return useAppUpdate()
      },
      { wrapper: Wrapper, initialProps: { isDirty: false } }
    )

    const calls = vi.mocked(setUpdateReloadGuard).mock.calls
    const [guard, onDeferred] = calls[calls.length - 1] ?? []
    if (!guard || !onDeferred) throw new Error('Reload guard not registered')

    act(() => {
      result.current.requestAppUpdate()
    })
    act(() => {
      navigate('/pets')
    })
    expect(triggerAppUpdate).toHaveBeenCalledOnce()
    expect(guard()).toBe(true)

    act(() => {
      onDeferred()
    })
    act(() => {
      navigate('/habits')
    })

    expect(triggerAppUpdate).toHaveBeenCalledTimes(2)
  })

  it('holds a background update after typing on the page, until the page changes', () => {
    const { Wrapper, navigate } = createAppUpdateHarness()
    const { result } = renderHook(() => useAppUpdate(), { wrapper: Wrapper })
    const input = document.createElement('input')
    document.body.appendChild(input)

    act(() => {
      result.current.requestAppUpdate()
    })
    input.dispatchEvent(new Event('input', { bubbles: true }))
    act(() => {
      setVisibility('hidden')
    })
    expect(triggerAppUpdate).not.toHaveBeenCalled()

    act(() => {
      navigate('/pets')
    })
    input.remove()

    expect(triggerAppUpdate).toHaveBeenCalledOnce()
  })

  it('holds the update while a write request is in flight', () => {
    inFlight.writes = 1
    const { Wrapper, navigate } = createAppUpdateHarness()
    const { result } = renderHook(() => useAppUpdate(), { wrapper: Wrapper })

    act(() => {
      result.current.requestAppUpdate()
    })
    act(() => {
      navigate('/pets')
    })
    expect(triggerAppUpdate).not.toHaveBeenCalled()

    inFlight.writes = 0
    act(() => {
      navigate('/habits')
    })
    expect(triggerAppUpdate).toHaveBeenCalledOnce()
  })
})
