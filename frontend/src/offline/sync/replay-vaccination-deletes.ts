import { onlineManager, type QueryClient } from '@tanstack/react-query'
import { invalidatePetVaccinations } from '@/lib/health-record-cache'
import { customInstance } from '@/api/orval-mutator'
import {
  claimPendingOperation,
  isPendingVaccinationDeleteOperation,
  isVaccinationDeletePayload,
  listOperations,
  updateOperation,
  type OfflineOperation,
} from '@/offline/operations'
import { extractHttpStatus } from '@/offline/queue-core'
import { handleReplayOperationError } from './replay-operation-error'
import { finalizeReplayedOperation } from './finalize-replayed-operation'

let replaying = false

async function deletePetVaccination(
  petId: number,
  recordId: number,
  idempotencyKey: string
): Promise<void> {
  await customInstance({
    url: `/pets/${petId}/vaccinations/${recordId}`,
    method: 'DELETE',
    headers: {
      'Idempotency-Key': idempotencyKey,
    },
  })
}

export async function replayVaccinationDeleteOperation(
  queryClient: QueryClient,
  candidate: OfflineOperation
): Promise<void> {
  const operation = await claimPendingOperation(candidate.id, isPendingVaccinationDeleteOperation)
  if (!operation) return

  if (!isVaccinationDeletePayload(operation.payload)) {
    await updateOperation(operation.id, {
      status: 'failed',
      attempts: operation.attempts + 1,
      lastError: 'Invalid vaccination delete payload',
    })
    return
  }

  const { petId, recordId } = operation.payload

  try {
    await deletePetVaccination(petId, recordId, operation.idempotencyKey)
    await finalizeReplayedOperation(queryClient, operation, () =>
      invalidatePetVaccinations(queryClient, petId)
    )
  } catch (error) {
    const status = extractHttpStatus(error)

    if (status === 404) {
      await finalizeReplayedOperation(queryClient, operation, () =>
        invalidatePetVaccinations(queryClient, petId)
      )
      return
    }

    await handleReplayOperationError(operation, error)
  }
}

export async function replayPendingVaccinationDeletes(queryClient: QueryClient): Promise<void> {
  if (replaying || !onlineManager.isOnline()) {
    return
  }

  replaying = true

  try {
    const pendingOperations = (await listOperations()).filter((operation) =>
      isPendingVaccinationDeleteOperation(operation)
    )

    for (const operation of pendingOperations) {
      if (!onlineManager.isOnline()) {
        break
      }

      await replayVaccinationDeleteOperation(queryClient, operation)
    }
  } finally {
    replaying = false
  }
}

export function resetVaccinationDeleteReplayForTests(): void {
  replaying = false
}
