import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'
import { useListSnapshot } from './use-list-snapshot'

const createStore = (initial: { id: number; status: string }[]) => {
  let items = initial
  const listeners = new Set<() => void>()
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    // A fresh array of fresh objects on every call, like the offline stores.
    read: () => items.map((item) => ({ ...item })),
    set: (next: { id: number; status: string }[]) => {
      items = next
      listeners.forEach((listener) => {
        listener()
      })
    },
  }
}

describe('useListSnapshot', () => {
  it('keeps the same array while the items are unchanged', () => {
    const store = createStore([{ id: 1, status: 'queued' }])
    const { result } = renderHook(() => useListSnapshot(store.subscribe, store.read))
    const first = result.current

    act(() => {
      store.set([{ id: 1, status: 'queued' }])
    })

    expect(result.current).toBe(first)
  })

  it('returns the new items when a field changes', () => {
    const store = createStore([{ id: 1, status: 'queued' }])
    const { result } = renderHook(() => useListSnapshot(store.subscribe, store.read))

    act(() => {
      store.set([{ id: 1, status: 'uploading' }])
    })

    expect(result.current).toEqual([{ id: 1, status: 'uploading' }])
  })
})

describe('useListSnapshot with renamed fields', () => {
  it('treats a renamed field as a change even when both values are undefined', () => {
    let items: object[] = [{ a: undefined }]
    const listeners = new Set<() => void>()
    const subscribe = (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
    const read = () => items.map((item) => ({ ...item }))
    const { result } = renderHook(() => useListSnapshot(subscribe, read))
    const first = result.current

    act(() => {
      items = [{ b: undefined }]
      listeners.forEach((listener) => {
        listener()
      })
    })

    expect(result.current).not.toBe(first)
    expect(result.current).toEqual([{ b: undefined }])
  })
})
