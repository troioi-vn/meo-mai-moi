import { onlineManager, type QueryClient } from '@tanstack/react-query'
import type { MedicalRecord } from '@/api/generated/model'
import { invalidatePetMedicalRecords } from '@/lib/health-record-cache'
import { customInstance } from '@/api/orval-mutator'
import {
  claimPendingOperation,
  isMedicalRecordUpdatePayload,
  isPendingMedicalRecordUpdateOperation,
  listOperations,
  updateOperation,
  type MedicalRecordUpdatePayload,
  type OfflineOperation,
} from '@/offline/operations'
import { handleReplayOperationError } from './replay-operation-error'
import { finalizeReplayedOperation } from './finalize-replayed-operation'
import { withBaseVersion } from './replay-request'

let replaying = false

function updateBodyFromPayload(payload: MedicalRecordUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {}

  if (payload.record_type !== undefined) {
    body.record_type = payload.record_type
  }
  if (payload.description !== undefined) {
    body.description = payload.description
  }
  if (payload.record_date !== undefined) {
    body.record_date = payload.record_date
  }
  if (payload.vet_name !== undefined) {
    body.vet_name = payload.vet_name
  }

  return body
}

async function updatePetMedicalRecord(
  petId: number,
  recordId: number,
  payload: Record<string, unknown>,
  idempotencyKey: string
): Promise<MedicalRecord> {
  return customInstance<MedicalRecord>({
    url: `/pets/${petId}/medical-records/${recordId}`,
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    data: payload,
  })
}

export async function replayMedicalRecordUpdateOperation(
  queryClient: QueryClient,
  candidate: OfflineOperation
): Promise<void> {
  const operation = await claimPendingOperation(candidate.id, isPendingMedicalRecordUpdateOperation)
  if (!operation) return

  if (!isMedicalRecordUpdatePayload(operation.payload)) {
    await updateOperation(operation.id, {
      status: 'failed',
      attempts: operation.attempts + 1,
      lastError: 'Invalid medical record update payload',
    })
    return
  }

  const petId = operation.payload.petId
  const updateBody = updateBodyFromPayload(operation.payload)
  if (Object.keys(updateBody).length === 0) {
    await updateOperation(operation.id, {
      status: 'failed',
      attempts: operation.attempts + 1,
      lastError: 'Empty medical record update payload',
    })
    return
  }

  try {
    await updatePetMedicalRecord(
      petId,
      operation.payload.recordId,
      withBaseVersion(updateBody, operation.baseVersion),
      operation.idempotencyKey
    )
    await finalizeReplayedOperation(queryClient, operation, () =>
      invalidatePetMedicalRecords(queryClient, petId)
    )
  } catch (error) {
    await handleReplayOperationError(operation, error)
  }
}

export async function replayPendingMedicalRecordUpdates(queryClient: QueryClient): Promise<void> {
  if (replaying || !onlineManager.isOnline()) {
    return
  }

  replaying = true

  try {
    const pendingOperations = (await listOperations()).filter((operation) =>
      isPendingMedicalRecordUpdateOperation(operation)
    )

    for (const operation of pendingOperations) {
      if (!onlineManager.isOnline()) {
        break
      }

      await replayMedicalRecordUpdateOperation(queryClient, operation)
    }
  } finally {
    replaying = false
  }
}

export function resetMedicalRecordUpdateReplayForTests(): void {
  replaying = false
}
