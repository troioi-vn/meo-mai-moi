import { getOperationIssuesSnapshot, subscribe, type OfflineOperation } from '@/offline/operations'
import { useListSnapshot } from './use-list-snapshot'

export function useOfflineOperationIssues(): OfflineOperation[] {
  return useListSnapshot(subscribe, getOperationIssuesSnapshot)
}
