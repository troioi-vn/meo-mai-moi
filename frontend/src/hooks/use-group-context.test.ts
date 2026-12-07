import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GroupSummary } from '@/api/groups'
import { readGroupContextSelection, writeGroupContextSelection } from '@/lib/group-context'
import { useGroupContext } from './use-group-context'

const state = vi.hoisted(() => ({
  isOnline: true,
  groups: undefined as GroupSummary[] | undefined,
  // Whether `groups` came from a fetch since mount that is not running or failed again.
  fresh: true,
  failed: false,
}))

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false }),
}))

vi.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => state.isOnline,
}))

vi.mock('@/api/groups', () => ({
  useGroups: () => ({
    data: state.groups,
    isLoading: state.groups === undefined,
    isFetchedAfterMount: state.groups !== undefined && state.fresh,
    isFetching: state.groups === undefined || !state.fresh,
    isError: state.failed,
  }),
}))

const group = (id: number) => ({ id, name: `Group ${String(id)}` }) as GroupSummary

describe('useGroupContext', () => {
  beforeEach(() => {
    localStorage.clear()
    state.isOnline = true
    state.groups = undefined
    state.fresh = true
    state.failed = false
    writeGroupContextSelection(7)
  })

  it('keeps the remembered group while groups are loading', () => {
    const { result, rerender } = renderHook(() => useGroupContext())
    expect(result.current.selection).toBe('all')
    expect(readGroupContextSelection()).toBe(7)

    state.groups = [group(7)]
    rerender()
    expect(result.current.selection).toBe(7)
    expect(result.current.activeGroup?.id).toBe(7)
  })

  it('keeps the remembered group while offline', () => {
    state.groups = [group(7)]
    state.isOnline = false
    const { result, rerender } = renderHook(() => useGroupContext())
    expect(result.current.selection).toBe('all')
    expect(readGroupContextSelection()).toBe(7)

    state.isOnline = true
    rerender()
    expect(result.current.selection).toBe(7)
  })

  it('keeps the remembered group while a cached list is refetching', () => {
    state.groups = [group(3)]
    state.fresh = false
    const { result, rerender } = renderHook(() => useGroupContext())
    expect(result.current.selection).toBe('all')
    expect(readGroupContextSelection()).toBe(7)

    state.groups = [group(3), group(7)]
    state.fresh = true
    rerender()
    expect(result.current.selection).toBe(7)
  })

  it('keeps the remembered group when a refresh fails and the cached list lacks it', () => {
    state.groups = [group(3)]
    state.failed = true
    const { result } = renderHook(() => useGroupContext())
    expect(result.current.selection).toBe('all')
    expect(readGroupContextSelection()).toBe(7)
  })

  it('forgets the group once the loaded list no longer has it', () => {
    state.groups = [group(3)]
    const { result } = renderHook(() => useGroupContext())
    expect(result.current.selection).toBe('all')
    expect(readGroupContextSelection()).toBe('all')
  })
})
