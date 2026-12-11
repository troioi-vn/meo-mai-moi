import type { OfflineOperation } from '@/offline/operations/types'

export function isProjectableOperation({ status }: OfflineOperation): boolean {
  return (
    status === 'pending' || status === 'syncing' || status === 'failed' || status === 'conflicted'
  )
}
