import { clear, createStore, del, entries, set } from 'idb-keyval'
import { createListenerHub, generateQueueId } from '@/offline/queue-core'
import type {
  EnqueueOperationInput,
  OfflineOperation,
  OfflineOperationPatch,
  OfflineOperationStatus,
} from './types'

const ACTIVE_OPERATION_STATUSES = new Set<OfflineOperationStatus>(['pending', 'syncing'])
const PENDING_OPERATION_STATUSES = ACTIVE_OPERATION_STATUSES

const ISSUE_OPERATION_STATUSES = new Set<OfflineOperationStatus>(['failed', 'conflicted'])

const store = createStore('meo-offline-operations', 'items')
const operations = new Map<string, OfflineOperation>()
const listenerHub = createListenerHub()
let snapshot: readonly OfflineOperation[] | undefined
let pendingWrite = Promise.resolve()
let initialized = false
let initializing: Promise<void> | null = null

function publishOperations() {
  snapshot = undefined
  listenerHub.notify()
}

function serializeWrite<T>(write: () => Promise<T>): Promise<T> {
  const result = pendingWrite.then(write)
  pendingWrite = result.then(
    () => undefined,
    () => undefined
  )
  return result
}

async function ensureInitialized() {
  if (initialized) return
  if (initializing) return initializing

  initializing = (async () => {
    const storedOperations = await entries<string, OfflineOperation>(store)
    operations.clear()
    for (const [id, operation] of storedOperations) {
      operations.set(
        id,
        // An interrupted request may already have committed with its original key.
        operation.status === 'syncing'
          ? { ...operation, status: 'pending', attempts: operation.attempts + 1 }
          : operation
      )
    }
    initialized = true
    publishOperations()
  })()

  return initializing
}

const persistOperation = async (operation: OfflineOperation) => {
  await set(operation.id, operation, store)
  operations.set(operation.id, operation)
  publishOperations()
}

export async function enqueueOperation(input: EnqueueOperationInput): Promise<string> {
  const now = Date.now()
  const operation: OfflineOperation = {
    id: generateQueueId(),
    idempotencyKey: input.idempotencyKey,
    entityType: input.entityType,
    entityId: input.entityId,
    localEntityId: input.localEntityId,
    operation: input.operation,
    payload: input.payload,
    baseVersion: input.baseVersion,
    status: 'pending',
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  }

  await serializeWrite(async () => {
    await ensureInitialized()
    await persistOperation(operation)
  })

  return operation.id
}

export function listOperationsSnapshot(): readonly OfflineOperation[] {
  snapshot ??= [...operations.values()].sort((left, right) => left.createdAt - right.createdAt)
  return snapshot
}

export async function listOperations(): Promise<OfflineOperation[]> {
  await pendingWrite
  await ensureInitialized()
  return [...listOperationsSnapshot()]
}

export function initializeOperationsStore(): Promise<void> {
  return ensureInitialized()
}

export async function getOperation(id: string): Promise<OfflineOperation | undefined> {
  await ensureInitialized()
  return operations.get(id)
}

export function claimPendingOperation(
  id: string,
  matches: (operation: OfflineOperation) => boolean
): Promise<OfflineOperation | undefined> {
  return serializeWrite(async () => {
    await ensureInitialized()
    const existing = operations.get(id)
    if (existing?.status !== 'pending' || !matches(existing)) return undefined

    const claimed: OfflineOperation = { ...existing, status: 'syncing', updatedAt: Date.now() }
    await persistOperation(claimed)
    return claimed
  })
}

function editableQueuedCreate(matches: (operation: OfflineOperation) => boolean): OfflineOperation {
  const existing = [...operations.values()].find(
    (operation) => operation.operation === 'create' && matches(operation)
  )

  if (!existing || existing.status === 'syncing' || existing.status === 'synced') {
    throw new Error('The queued record is no longer available to edit or cancel')
  }

  return existing
}

export function editQueuedCreate<Payload>(
  matches: (operation: OfflineOperation) => boolean,
  edit: (payload: unknown) => Payload
): Promise<OfflineOperation & { payload: Payload }> {
  return serializeWrite(async () => {
    await ensureInitialized()
    const existing = editableQueuedCreate(matches)
    const updated = {
      ...existing,
      status: 'pending' as const,
      lastError: undefined,
      payload: edit(existing.payload),
      updatedAt: Date.now(),
    }

    await persistOperation(updated)
    return updated
  })
}

export function cancelQueuedCreate(
  matches: (operation: OfflineOperation) => boolean
): Promise<void> {
  return serializeWrite(async () => {
    await ensureInitialized()
    await deleteOperation(editableQueuedCreate(matches).id)
  })
}

export function updateOperation(
  id: string,
  patch: OfflineOperationPatch,
  matches?: (operation: OfflineOperation) => boolean
): Promise<OfflineOperation | undefined> {
  return serializeWrite(async () => {
    await ensureInitialized()
    const existing = operations.get(id)
    if (!existing || (matches && !matches(existing))) return undefined

    const updated = {
      ...existing,
      ...patch,
      updatedAt: Date.now(),
    }

    await persistOperation(updated)
    return updated
  })
}

async function deleteOperation(id: string): Promise<void> {
  await del(id, store)
  operations.delete(id)
  publishOperations()
}

export function removeOperation(id: string): Promise<void> {
  return serializeWrite(async () => {
    await ensureInitialized()
    if (operations.has(id)) await deleteOperation(id)
  })
}

export function retryFailedOperation(id: string): Promise<OfflineOperation | undefined> {
  return serializeWrite(async () => {
    await ensureInitialized()
    const existing = operations.get(id)
    if (existing?.status !== 'failed') return undefined

    const updated: OfflineOperation = {
      ...existing,
      status: 'pending',
      lastError: undefined,
      updatedAt: Date.now(),
    }

    await persistOperation(updated)
    return updated
  })
}

export function discardOperation(id: string): Promise<boolean> {
  return serializeWrite(async () => {
    await ensureInitialized()
    const existing = operations.get(id)
    if (!existing || !ISSUE_OPERATION_STATUSES.has(existing.status)) return false

    await deleteOperation(id)
    return true
  })
}

export function clearOperations(): Promise<void> {
  return serializeWrite(async () => {
    await awaitStoreInitialization()
    await clear(store)
    operations.clear()
    initialized = false
    initializing = null
    publishOperations()
  })
}

export function subscribe(listener: () => void) {
  void ensureInitialized()

  return listenerHub.subscribe(listener)
}

export function getOperationCountSnapshot(): number {
  return operations.size
}

export function getPendingOperationCountSnapshot(): number {
  return countOperationsByStatus(PENDING_OPERATION_STATUSES)
}

export function getSyncingOperationCountSnapshot(): number {
  return countOperationsByStatus(new Set<OfflineOperationStatus>(['syncing']))
}

export function getFailedOperationCountSnapshot(): number {
  return countOperationsByStatus(new Set<OfflineOperationStatus>(['failed']))
}

export function getConflictedOperationCountSnapshot(): number {
  return countOperationsByStatus(new Set<OfflineOperationStatus>(['conflicted']))
}

function countOperationsByStatus(statuses: Set<OfflineOperationStatus>): number {
  let count = 0
  for (const operation of operations.values()) {
    if (statuses.has(operation.status)) {
      count++
    }
  }
  return count
}

export function getOperationIssuesSnapshot(): OfflineOperation[] {
  return [...operations.values()]
    .filter((operation) => ISSUE_OPERATION_STATUSES.has(operation.status))
    .sort((left, right) => right.updatedAt - left.updatedAt)
}

export function getOperationIssueCountSnapshot(): number {
  let count = 0
  for (const operation of operations.values()) {
    if (ISSUE_OPERATION_STATUSES.has(operation.status)) {
      count++
    }
  }
  return count
}

async function awaitStoreInitialization() {
  if (!initializing) return

  try {
    await initializing
  } catch {
    // Prior init failed; continue with clear.
  }
}

export async function resetOperationsStoreForTests(): Promise<void> {
  listenerHub.clear()
  await clearOperations()
}

/** Clears in-memory state only; IndexedDB data remains for persistence tests. */
export async function resetOperationsStoreMemoryForTests(): Promise<void> {
  await pendingWrite
  await awaitStoreInitialization()
  operations.clear()
  snapshot = undefined
  listenerHub.clear()
  initialized = false
  initializing = null
}
