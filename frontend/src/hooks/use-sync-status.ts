import { useEffect, useRef } from 'react'
import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { toast } from '@/lib/i18n-toast'
import { processQueue, subscribe as subscribeUploads } from '@/lib/media-upload-queue'
import { buildSyncSnapshot, getSyncIssueIdsSnapshot } from '@/lib/sync-snapshot'
import { initializeOperationsStore, subscribe as subscribeOperations } from '@/offline/operations'
import { replayPendingOfflineOperations } from '@/offline/sync'

export function useSyncStatus() {
  const queryClient = useQueryClient()
  const syncAttempt = useRef<{ issueIds: Set<string>; hadIssue: boolean } | null>(null)

  useEffect(() => {
    // Cold-start recovery: the transition effect below only fires on an
    // offline -> online edge, so a PWA reopened while already online would
    // otherwise never replay operations queued in a previous session.
    void initializeOperationsStore().then(() => {
      if (onlineManager.isOnline()) {
        void processQueue()
        void replayPendingOfflineOperations(queryClient)
      }
    })
  }, [queryClient])

  useEffect(() => {
    // Capture existing issues on the reconnect event before replay can publish queue updates.
    return onlineManager.subscribe((isOnline) => {
      if (!isOnline) return

      if (buildSyncSnapshot(queryClient).hasActiveWork) {
        syncAttempt.current ??= { issueIds: new Set(getSyncIssueIdsSnapshot()), hadIssue: false }
        toast.info('common:status.syncing')
      }

      void processQueue()
      void replayPendingOfflineOperations(queryClient)
    })
  }, [queryClient])

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!buildSyncSnapshot(queryClient).hasActiveWork) {
        return
      }
      event.preventDefault()
    }

    window.addEventListener('beforeunload', handler)
    return () => {
      window.removeEventListener('beforeunload', handler)
    }
  }, [queryClient])

  useEffect(() => {
    const processState = () => {
      const attempt = syncAttempt.current
      if (!attempt) return

      const snapshot = buildSyncSnapshot(queryClient)
      const issueIds = snapshot.hasIssues ? getSyncIssueIdsSnapshot() : []
      // Retain failures even if they are dismissed before the other work completes.
      attempt.hadIssue ||= issueIds.some((id) => !attempt.issueIds.has(id))
      attempt.issueIds = new Set(issueIds)

      if (snapshot.isDrained) {
        syncAttempt.current = null
        if (!attempt.hadIssue) toast.success('common:status.syncComplete')
      }
    }

    const unsubscribeUploads = subscribeUploads(processState)
    const unsubscribeOperations = subscribeOperations(processState)

    processState()

    return () => {
      unsubscribeUploads()
      unsubscribeOperations()
    }
  }, [queryClient])
}
