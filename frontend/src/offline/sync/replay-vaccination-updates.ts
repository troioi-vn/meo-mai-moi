import { onlineManager, type QueryClient } from '@tanstack/react-query'
import type { VaccinationRecord } from '@/api/generated/model'
import { invalidatePetVaccinations } from '@/lib/health-record-cache'
import { customInstance } from '@/api/orval-mutator'
import {
  claimPendingOperation,
  isPendingVaccinationUpdateOperation,
  isVaccinationUpdatePayload,
  listOperations,
  updateOperation,
  type OfflineOperation,
  type VaccinationUpdatePayload,
} from '@/offline/operations'
import { handleReplayOperationError } from './replay-operation-error'
import { finalizeReplayedOperation } from './finalize-replayed-operation'
import { withBaseVersion } from './replay-request'

let replaying = false

function updateBodyFromPayload(payload: VaccinationUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {}

  if (payload.vaccine_name !== undefined) {
    body.vaccine_name = payload.vaccine_name
  }
  if (payload.administered_at !== undefined) {
    body.administered_at = payload.administered_at
  }
  if (payload.due_at !== undefined) {
    body.due_at = payload.due_at
  }
  if (payload.notes !== undefined) {
    body.notes = payload.notes
  }

  return body
}

async function updatePetVaccination(
  petId: number,
  recordId: number,
  payload: Record<string, unknown>,
  idempotencyKey: string
): Promise<VaccinationRecord> {
  return customInstance<VaccinationRecord>({
    url: `/pets/${petId}/vaccinations/${recordId}`,
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    data: payload,
  })
}

export async function replayVaccinationUpdateOperation(
  queryClient: QueryClient,
  candidate: OfflineOperation
): Promise<void> {
  const operation = await claimPendingOperation(candidate.id, isPendingVaccinationUpdateOperation)
  if (!operation) return

  if (!isVaccinationUpdatePayload(operation.payload)) {
    await updateOperation(operation.id, {
      status: 'failed',
      attempts: operation.attempts + 1,
      lastError: 'Invalid vaccination update payload',
    })
    return
  }

  const petId = operation.payload.petId
  const updateBody = updateBodyFromPayload(operation.payload)
  if (Object.keys(updateBody).length === 0) {
    await updateOperation(operation.id, {
      status: 'failed',
      attempts: operation.attempts + 1,
      lastError: 'Empty vaccination update payload',
    })
    return
  }

  try {
    await updatePetVaccination(
      petId,
      operation.payload.recordId,
      withBaseVersion(updateBody, operation.baseVersion),
      operation.idempotencyKey
    )
    await finalizeReplayedOperation(queryClient, operation, () =>
      invalidatePetVaccinations(queryClient, petId)
    )
  } catch (error) {
    await handleReplayOperationError(operation, error)
  }
}

export async function replayPendingVaccinationUpdates(queryClient: QueryClient): Promise<void> {
  if (replaying || !onlineManager.isOnline()) {
    return
  }

  replaying = true

  try {
    const pendingOperations = (await listOperations()).filter((operation) =>
      isPendingVaccinationUpdateOperation(operation)
    )

    for (const operation of pendingOperations) {
      if (!onlineManager.isOnline()) {
        break
      }

      await replayVaccinationUpdateOperation(queryClient, operation)
    }
  } finally {
    replaying = false
  }
}

export function resetVaccinationUpdateReplayForTests(): void {
  replaying = false
}
