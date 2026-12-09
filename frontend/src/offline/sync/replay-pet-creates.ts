import { onlineManager, type QueryClient } from '@tanstack/react-query'
import type { Pet } from '@/api/generated/model'
import { invalidatePetCollectionQueries } from '@/lib/pet-cache'
import { customInstance } from '@/api/orval-mutator'
import { promotePendingPetPhoto } from '@/lib/media-upload-queue'
import {
  claimPendingOperation,
  isPendingPetCreateOperation,
  isPetCreatePayload,
  listOperations,
  updateOperation,
  type OfflineOperation,
} from '@/offline/operations'
import { handleReplayOperationError } from './replay-operation-error'
import { finalizeReplayedOperation } from './finalize-replayed-operation'
import { remapPetLocalId } from './remap-pet-local-id'

let replaying = false

async function createPet(payload: Pet, idempotencyKey: string): Promise<Pet> {
  return customInstance<Pet>({
    url: '/pets',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    data: payload,
  })
}

export async function replayPetCreateOperation(
  queryClient: QueryClient,
  candidate: OfflineOperation
): Promise<void> {
  const operation = await claimPendingOperation(candidate.id, isPendingPetCreateOperation)
  if (!operation) return

  if (!isPetCreatePayload(operation.payload)) {
    await updateOperation(operation.id, {
      status: 'failed',
      attempts: operation.attempts + 1,
      lastError: 'Invalid pet create payload',
    })
    return
  }

  const localEntityId = operation.localEntityId ?? operation.id

  try {
    const createdPet = await createPet(operation.payload as Pet, operation.idempotencyKey)

    await remapPetLocalId(localEntityId, createdPet.id)
    await promotePendingPetPhoto({
      petId: createdPet.id,
      localEntityId,
    })

    await finalizeReplayedOperation(queryClient, operation, () =>
      invalidatePetCollectionQueries(queryClient)
    )
  } catch (error) {
    await handleReplayOperationError(operation, error)
  }
}

export async function replayPendingPetCreates(queryClient: QueryClient): Promise<void> {
  if (replaying || !onlineManager.isOnline()) {
    return
  }

  replaying = true

  try {
    const pendingOperations = (await listOperations()).filter((operation) =>
      isPendingPetCreateOperation(operation)
    )

    for (const operation of pendingOperations) {
      if (!onlineManager.isOnline()) {
        break
      }

      await replayPetCreateOperation(queryClient, operation)
    }
  } finally {
    replaying = false
  }
}

export function resetPetCreateReplayForTests(): void {
  replaying = false
}
