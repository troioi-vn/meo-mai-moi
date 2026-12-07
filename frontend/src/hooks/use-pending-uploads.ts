import { useCallback } from 'react'
import {
  createPreviewUrl,
  getPendingUploadsFor,
  subscribe,
  type QueueUploadTarget,
  type PendingUploadView,
} from '@/lib/media-upload-queue'
import { useListSnapshot } from './use-list-snapshot'

export interface PendingUploadPreview extends PendingUploadView {
  previewUrl: string
}

const readPendingUploads = (target: QueueUploadTarget): PendingUploadPreview[] =>
  getPendingUploadsFor(target).map((upload) => ({
    ...upload,
    previewUrl: createPreviewUrl(upload.id),
  }))

export function usePendingUploads(target: QueueUploadTarget): PendingUploadPreview[] {
  const targetKey = JSON.stringify(target)
  const read = useCallback(
    () => readPendingUploads(JSON.parse(targetKey) as QueueUploadTarget),
    [targetKey]
  )

  return useListSnapshot(subscribe, read)
}
