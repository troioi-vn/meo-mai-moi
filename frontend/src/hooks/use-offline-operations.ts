import { useSyncExternalStore } from 'react'
import { listOperationsSnapshot, subscribe, type OfflineOperation } from '@/offline/operations'

const empty: readonly OfflineOperation[] = []
const emptyOperations = () => empty
const skipSubscription = () => () => {
  // A disabled snapshot has no listener to remove.
}

export function useOfflineOperations(enabled: boolean): readonly OfflineOperation[] {
  return useSyncExternalStore(
    enabled ? subscribe : skipSubscription,
    enabled ? listOperationsSnapshot : emptyOperations,
    emptyOperations
  )
}
