import { onlineManager, type QueryClient } from '@tanstack/react-query'
import type { PutPetsIdStatusBody } from '@/api/generated/model/putPetsIdStatusBody'
import { invalidatePetCollectionQueries, invalidatePetProfileQueries } from '@/lib/pet-cache'
import { customInstance } from '@/api/orval-mutator'
import {
  claimPendingOperation,
  isPendingPetStatusUpdateOperation,
  isPetStatusUpdatePayload,
  listOperations,
  updateOperation,
  type OfflineOperation,
} from '@/offline/operations'
import { handleReplayOperationError } from './replay-operation-error'
import { finalizeReplayedOperation } from './finalize-replayed-operation'

let replaying = false

async function updatePetStatus(
  petId: number,
  payload: PutPetsIdStatusBody,
  idempotencyKey: string
): Promise<void> {
  await customInstance({
    url: `/pets/${petId}/status`,
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    data: payload,
  })
}

export async function replayPetStatusUpdateOperation(
  queryClient: QueryClient,
  candidate: OfflineOperation
): Promise<void> {
  const operation = await claimPendingOperation(candidate.id, isPendingPetStatusUpdateOperation)
  if (!operation) return

  if (!isPetStatusUpdatePayload(operation.payload)) {
    await updateOperation(operation.id, {
      status: 'failed',
      attempts: operation.attempts + 1,
      lastError: 'Invalid pet status update payload',
    })
    return
  }

  const { petId, status } = operation.payload
  if (!Number.isFinite(petId) || petId <= 0) {
    await updateOperation(operation.id, { status: 'pending' })
    return
  }

  try {
    await updatePetStatus(petId, { status }, operation.idempotencyKey)
    await finalizeReplayedOperation(queryClient, operation, async () => {
      await invalidatePetProfileQueries(queryClient, petId)
      await invalidatePetCollectionQueries(queryClient)
    })
  } catch (error) {
    await handleReplayOperationError(operation, error)
  }
}

export async function replayPendingPetStatusUpdates(queryClient: QueryClient): Promise<void> {
  if (replaying || !onlineManager.isOnline()) {
    return
  }

  replaying = true

  try {
    const pendingOperations = (await listOperations()).filter((operation) =>
      isPendingPetStatusUpdateOperation(operation)
    )

    for (const operation of pendingOperations) {
      if (!onlineManager.isOnline()) {
        break
      }

      await replayPetStatusUpdateOperation(queryClient, operation)
    }
  } finally {
    replaying = false
  }
}

export function resetPetStatusUpdateReplayForTests(): void {
  replaying = false
}
