import { useCallback, useEffect, useState } from 'react'
import { useNetworkStatus } from '@/hooks/use-network-status'
import { useGroups, type GroupSummary } from '@/api/groups'
import {
  readGroupContextSelection,
  writeGroupContextSelection,
  type GroupContextSelection,
} from '@/lib/group-context'
import { useAuth } from '@/hooks/use-auth'

const EMPTY_GROUPS: GroupSummary[] = []

/**
 * Pets-page Group context: All pets vs a named Group.
 * Remembered locally. Shows All pets while offline or loading, and forgets the Group once
 * access to it disappears.
 */
export function useGroupContext() {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const isOnline = useNetworkStatus()
  const [selection, setSelectionState] = useState<GroupContextSelection>(() =>
    readGroupContextSelection()
  )

  const groupsQuery = useGroups({
    enabled: !authLoading && isAuthenticated,
  })

  const groups = groupsQuery.data ?? EMPTY_GROUPS
  const hasGroups = groups.length > 0

  // The remembered Group, if the current list has it. A cached list can be stale (shown
  // while it refetches, or kept after a failed refetch), so only a list fetched since
  // mount, with no fetch running and no error, may erase the remembered choice.
  const rememberedGroup =
    selection === 'all' ? null : (groups.find((g) => g.id === selection) ?? null)
  const listConfirmed =
    groupsQuery.isFetchedAfterMount && !groupsQuery.isFetching && !groupsQuery.isError
  if (selection !== 'all' && rememberedGroup == null && listConfirmed) {
    setSelectionState('all')
  }

  useEffect(() => {
    writeGroupContextSelection(selection)
  }, [selection])

  const setSelection = useCallback(
    (next: GroupContextSelection) => {
      if (!isOnline) return
      setSelectionState(next)
      writeGroupContextSelection(next)
    },
    [isOnline]
  )

  // Offline, the pets page shows All pets without forgetting the remembered Group.
  const activeGroup = isOnline ? rememberedGroup : null
  const activeGroupId = activeGroup?.id ?? null
  const resolvedSelection: GroupContextSelection = activeGroupId ?? 'all'

  return {
    groups,
    hasGroups,
    isLoadingGroups: groupsQuery.isLoading,
    isOnline,
    selection: resolvedSelection,
    setSelection,
    activeGroupId,
    activeGroup,
    groupsSwitchingDisabled: !isOnline,
  }
}
