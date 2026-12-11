import { onlineManager, type QueryClient } from '@tanstack/react-query'
import type { PostPetsPetWeightsBody } from '@/api/generated/model'
import { invalidatePetWeights } from '@/lib/health-record-cache'
import { customInstance } from '@/api/orval-mutator'
import type { WeightHistory } from '@/api/generated/model'
import {
  claimPendingOperation,
  isPendingWeightCreateOperation,
  isWeightCreatePayload,
  listOperations,
  updateOperation,
  type OfflineOperation,
} from '@/offline/operations'
import { handleReplayOperationError } from './replay-operation-error'
import { finalizeReplayedOperation } from './finalize-replayed-operation'

let replaying = false

async function createPetWeight(
  petId: number,
  payload: PostPetsPetWeightsBody,
  idempotencyKey: string
): Promise<WeightHistory> {
  return customInstance<WeightHistory>({
    url: `/pets/${petId}/weights`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    data: payload,
  })
}

export async function replayWeightCreateOperation(
  queryClient: QueryClient,
  candidate: OfflineOperation
): Promise<void> {
  const operation = await claimPendingOperation(candidate.id, isPendingWeightCreateOperation)
  if (!operation) return

  if (!isWeightCreatePayload(operation.payload)) {
    await updateOperation(operation.id, {
      status: 'failed',
      attempts: operation.attempts + 1,
      lastError: 'Invalid weight create payload',
    })
    return
  }

  const petId = Number(operation.entityId)
  if (!Number.isFinite(petId) || petId <= 0) {
    await updateOperation(operation.id, {
      status: 'failed',
      attempts: operation.attempts + 1,
      lastError: 'Invalid pet id for weight create replay',
    })
    return
  }

  try {
    await createPetWeight(petId, operation.payload, operation.idempotencyKey)
    await finalizeReplayedOperation(queryClient, operation, () =>
      invalidatePetWeights(queryClient, petId)
    )
  } catch (error) {
    await handleReplayOperationError(operation, error)
  }
}

export async function replayPendingWeightCreates(queryClient: QueryClient): Promise<void> {
  if (replaying || !onlineManager.isOnline()) {
    return
  }

  replaying = true

  try {
    const pendingOperations = (await listOperations()).filter((operation) =>
      isPendingWeightCreateOperation(operation)
    )

    for (const operation of pendingOperations) {
      if (!onlineManager.isOnline()) {
        break
      }

      await replayWeightCreateOperation(queryClient, operation)
    }
  } finally {
    replaying = false
  }
}

export function resetWeightCreateReplayForTests(): void {
  replaying = false
}
