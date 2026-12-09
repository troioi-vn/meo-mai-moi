import { listOperationsSnapshot, subscribe, type OfflineOperation } from '@/offline/operations'
import { useListSnapshot } from './use-list-snapshot'

const emptyOperations = (): OfflineOperation[] => []
const skipSubscription = () => () => {
  // A disabled snapshot has no listener to remove.
}

export function useOfflineOperations(enabled: boolean): OfflineOperation[] {
  return useListSnapshot(
    enabled ? subscribe : skipSubscription,
    enabled ? listOperationsSnapshot : emptyOperations
  )
}

export function isProjectableOperation({ status }: OfflineOperation): boolean {
  return (
    status === 'pending' || status === 'syncing' || status === 'failed' || status === 'conflicted'
  )
}
