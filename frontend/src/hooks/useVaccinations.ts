import { useState, useCallback, useMemo } from 'react'
import { isProjectableOperation } from '@/offline/projections/operation-status'
import { useOfflineOperations } from '@/hooks/use-offline-operations'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import {
  getGetPetsPetVaccinationsQueryOptions,
  useGetPetsPetVaccinations,
  usePostPetsPetVaccinations,
  usePutPetsPetVaccinationsRecord,
  useDeletePetsPetVaccinationsRecord,
  usePostPetsPetVaccinationsRecordRenew,
  usePostPetsPetVaccinationsRecordReactivate,
  usePostPetsPetVaccinationsRecordPhoto,
  useDeletePetsPetVaccinationsRecordPhoto,
} from '@/api/generated/pets/pets'
import type { VaccinationRecord } from '@/api/generated/model'
import type { GetPetsPetVaccinationsStatus as VaccinationStatus } from '@/api/generated/model'
import { useNetworkStatus } from '@/hooks/use-network-status'
import { invalidatePetVaccinations } from '@/lib/health-record-cache'
import {
  cancelQueuedCreate,
  editQueuedCreate,
  enqueueOperation,
  isActiveVaccinationDeleteOperation,
  isPendingVaccinationUpdateOperation,
  isVaccinationCreatePayload,
  isVaccinationDeletePayload,
  isVaccinationUpdatePayload,
  listOperations,
  removeOperation,
  type OfflineOperation,
  type OfflineOperationStatus,
} from '@/offline/operations'
import {
  pendingVaccinationNumericId,
  pendingVaccinationToRecord,
  projectVaccinations,
  type ProjectedVaccinationCreate,
  type ProjectedVaccinationDelete,
  type ProjectedVaccinationUpdate,
} from '@/offline/projections'
import { generateQueueId } from '@/offline/queue-core'
import { entityVersionFromRecord } from '@/offline/entity-version'
import type { FinanceExpenseInput } from '@/components/finance/FinanceExpenseFields'
import i18n from '@/i18n'

const EMPTY_VACCINATION_RECORDS: VaccinationRecord[] = []

export const VACCINATION_ONLINE_ONLY_ERROR = 'This action requires an internet connection'

export type PendingVaccinationCreate = ProjectedVaccinationCreate

export type PendingVaccinationUpdate = ProjectedVaccinationUpdate & {
  operationId: string
}

export type PendingVaccinationDelete = ProjectedVaccinationDelete

export interface UseVaccinationsResult {
  items: VaccinationRecord[]
  pendingCreates: PendingVaccinationCreate[]
  pendingUpdates: PendingVaccinationUpdate[]
  pendingDeletes: PendingVaccinationDelete[]
  isPendingCreate: (id: number) => boolean
  getDueDateChangeStatus: (record: VaccinationRecord) => OfflineOperationStatus | undefined
  loading: boolean
  error: string | null
  status: VaccinationStatus
  setStatus: (status: VaccinationStatus) => void
  create: (payload: {
    vaccine_name: string
    administered_at: string
    due_at?: string | null
    notes?: string | null
    finance_expense?: FinanceExpenseInput | null
  }) => Promise<VaccinationRecord>
  update: (
    id: number,
    payload: Partial<{
      vaccine_name: string
      administered_at: string
      due_at?: string | null
      notes?: string | null
      finance_expense?: FinanceExpenseInput | null
    }>
  ) => Promise<void>
  remove: (id: number) => Promise<void>
  renew: (
    id: number,
    payload: {
      vaccine_name: string
      administered_at: string
      due_at?: string | null
      notes?: string | null
      finance_expense?: FinanceExpenseInput | null
    }
  ) => Promise<VaccinationRecord>
  reactivate: (id: number) => Promise<void>
  reload: () => Promise<void>
  uploadPhoto: (recordId: number, file: File) => Promise<VaccinationRecord>
  deletePhoto: (recordId: number) => Promise<void>
}

function operationToPendingVaccination(
  operation: OfflineOperation
): PendingVaccinationCreate | null {
  if (!isVaccinationCreatePayload(operation.payload)) return null

  const { petId: _petId, ...createPayload } = operation.payload

  return {
    localEntityId: operation.localEntityId ?? operation.id,
    status: operation.status,
    ...createPayload,
  }
}

function operationToPendingVaccinationUpdate(
  operation: OfflineOperation
): PendingVaccinationUpdate | null {
  if (!isVaccinationUpdatePayload(operation.payload)) return null

  const { petId: _petId, recordId, ...updatePayload } = operation.payload

  return {
    operationId: operation.id,
    status: operation.status,
    recordId,
    ...updatePayload,
  }
}

function operationToPendingVaccinationDelete(
  operation: OfflineOperation
): PendingVaccinationDelete | null {
  if (!isVaccinationDeletePayload(operation.payload)) return null

  const { petId: _petId, recordId } = operation.payload

  return { recordId, status: operation.status }
}

function isProjectableVaccinationCreateOperation(
  operation: OfflineOperation,
  petId: number
): boolean {
  return (
    operation.entityType === 'vaccination' &&
    operation.operation === 'create' &&
    isProjectableOperation(operation) &&
    isVaccinationCreatePayload(operation.payload) &&
    String(operation.payload.petId) === String(petId)
  )
}

function isProjectableVaccinationUpdateOperation(
  operation: OfflineOperation,
  petId: number
): boolean {
  return (
    operation.entityType === 'vaccination' &&
    operation.operation === 'update' &&
    isProjectableOperation(operation) &&
    isVaccinationUpdatePayload(operation.payload) &&
    String(operation.payload.petId) === String(petId)
  )
}

function isProjectableVaccinationDeleteOperation(
  operation: OfflineOperation,
  petId: number
): boolean {
  return (
    operation.entityType === 'vaccination' &&
    operation.operation === 'delete' &&
    isProjectableOperation(operation) &&
    isVaccinationDeletePayload(operation.payload) &&
    String(operation.payload.petId) === String(petId)
  )
}

export const useVaccinations = (
  petId: number,
  initialStatus: VaccinationStatus = 'active',
  { allPages = false }: { allPages?: boolean } = {}
): UseVaccinationsResult => {
  const queryClient = useQueryClient()
  const isOnline = useNetworkStatus()
  const [status, setStatus] = useState<VaccinationStatus>(initialStatus)

  const params = { page: 1, status }
  const {
    data: queryData,
    isLoading,
    isError,
  } = useGetPetsPetVaccinations(petId, params, {
    query: { enabled: petId > 0 },
  })
  const lastPage = queryData?.meta && 'last_page' in queryData.meta ? queryData.meta.last_page : 1
  const remaining = useQueries({
    queries:
      allPages && typeof lastPage === 'number'
        ? Array.from({ length: lastPage - 1 }, (_, index) =>
            getGetPetsPetVaccinationsQueryOptions(petId, { page: index + 2, status })
          )
        : [],
    combine: (results) => ({
      items: results.flatMap((result) => result.data?.data ?? []),
      pending: results.some((result) => result.isPending && !result.isPaused),
      unavailable: results.some((result) => result.isError || !Array.isArray(result.data?.data)),
    }),
  })

  const operations = useOfflineOperations(petId > 0)
  const { pendingCreates, pendingUpdates, pendingDeletes } = useMemo(
    () => ({
      pendingCreates: operations
        .filter((operation) => isProjectableVaccinationCreateOperation(operation, petId))
        .map(operationToPendingVaccination)
        .filter((pending) => pending !== null),
      pendingUpdates: operations
        .filter((operation) => isProjectableVaccinationUpdateOperation(operation, petId))
        .map(operationToPendingVaccinationUpdate)
        .filter((pending) => pending !== null),
      pendingDeletes: operations
        .filter((operation) => isProjectableVaccinationDeleteOperation(operation, petId))
        .map(operationToPendingVaccinationDelete)
        .filter((pending) => pending !== null),
    }),
    [operations, petId]
  )

  const serverItems = useMemo(() => {
    const firstPage = queryData?.data ?? EMPTY_VACCINATION_RECORDS
    return allPages ? [...firstPage, ...remaining.items] : firstPage
  }, [allPages, queryData, remaining.items])
  const items = useMemo(() => {
    return projectVaccinations(serverItems, pendingCreates, pendingUpdates, pendingDeletes, petId, {
      includePendingCreates: status === 'active' || status === 'all',
    })
  }, [pendingCreates, pendingUpdates, pendingDeletes, petId, serverItems, status])

  const pendingCreateStatuses = useMemo(
    () =>
      new Map(
        pendingCreates.map(({ localEntityId, status }) => [
          pendingVaccinationNumericId(localEntityId),
          status,
        ])
      ),
    [pendingCreates]
  )

  const isPendingCreate = useCallback(
    (id: number) => pendingCreateStatuses.has(id),
    [pendingCreateStatuses]
  )

  const serverDueDates = useMemo(
    () => new Map(serverItems.map(({ id, due_at }) => [id, due_at?.slice(0, 10)])),
    [serverItems]
  )
  const pendingUpdateStatuses = useMemo(
    () => new Map(pendingUpdates.map(({ recordId, status }) => [recordId, status])),
    [pendingUpdates]
  )
  const getDueDateChangeStatus = ({ id, due_at }: VaccinationRecord) => {
    if (id == null) return undefined
    if (isPendingCreate(id)) return due_at ? pendingCreateStatuses.get(id) : undefined
    if (serverDueDates.get(id) === due_at?.slice(0, 10)) return undefined
    return pendingUpdateStatuses.get(id)
  }

  const loading = isLoading || remaining.pending
  const incomplete =
    allPages && !loading && (!Array.isArray(queryData?.data) || remaining.unavailable)
  const error = isError || incomplete ? 'Failed to load vaccinations' : null

  const invalidate = useCallback(() => {
    return invalidatePetVaccinations(queryClient, petId)
  }, [queryClient, petId])

  const createMutation = usePostPetsPetVaccinations()
  const updateMutation = usePutPetsPetVaccinationsRecord()
  const deleteMutation = useDeletePetsPetVaccinationsRecord()
  const reactivateMutation = usePostPetsPetVaccinationsRecordReactivate()
  const renewMutation = usePostPetsPetVaccinationsRecordRenew()
  const uploadPhotoMutation = usePostPetsPetVaccinationsRecordPhoto()
  const deletePhotoMutation = useDeletePetsPetVaccinationsRecordPhoto()

  const create = useCallback(
    async (payload: {
      vaccine_name: string
      administered_at: string
      due_at?: string | null
      notes?: string | null
      finance_expense?: FinanceExpenseInput | null
    }): Promise<VaccinationRecord> => {
      if (!isOnline) {
        if (payload.finance_expense) throw new Error(VACCINATION_ONLINE_ONLY_ERROR)
        const localEntityId = generateQueueId()

        await enqueueOperation({
          idempotencyKey: localEntityId,
          entityType: 'vaccination',
          entityId: petId,
          operation: 'create',
          localEntityId,
          payload: {
            petId,
            vaccine_name: payload.vaccine_name,
            administered_at: payload.administered_at,
            due_at: payload.due_at ?? null,
            notes: payload.notes ?? null,
          },
        })

        const pending: PendingVaccinationCreate = {
          localEntityId,
          vaccine_name: payload.vaccine_name,
          administered_at: payload.administered_at,
          due_at: payload.due_at ?? null,
          notes: payload.notes ?? null,
        }

        return pendingVaccinationToRecord(pending, petId)
      }

      const created = await createMutation.mutateAsync({
        pet: petId,
        data: {
          vaccine_name: payload.vaccine_name,
          administered_at: payload.administered_at,
          due_at: payload.due_at ?? undefined,
          notes: payload.notes ?? undefined,
          finance_expense: payload.finance_expense ?? undefined,
        },
      })
      await invalidate()
      return created
    },
    [createMutation, petId, invalidate, isOnline]
  )

  const update = useCallback(
    async (
      id: number,
      payload: Partial<{
        vaccine_name: string
        administered_at: string
        due_at?: string | null
        notes?: string | null
        finance_expense?: FinanceExpenseInput | null
      }>
    ) => {
      if (id < 0) {
        await editQueuedCreate(
          (operation) =>
            isProjectableVaccinationCreateOperation(operation, petId) &&
            pendingVaccinationNumericId(operation.localEntityId ?? operation.id) === id,
          (current) => {
            if (!isVaccinationCreatePayload(current))
              throw new Error('Invalid queued vaccination payload')
            return {
              ...current,
              vaccine_name: payload.vaccine_name ?? current.vaccine_name,
              administered_at: payload.administered_at ?? current.administered_at,
              due_at: payload.due_at !== undefined ? payload.due_at : current.due_at,
              notes: payload.notes !== undefined ? payload.notes : current.notes,
            }
          }
        )
        return
      }

      if (!isOnline) {
        const idempotencyKey = generateQueueId()
        const existingItem = serverItems.find((item) => item.id === id)

        await enqueueOperation({
          idempotencyKey,
          entityType: 'vaccination',
          entityId: id,
          operation: 'update',
          baseVersion: entityVersionFromRecord(existingItem),
          payload: {
            petId,
            recordId: id,
            ...payload,
          },
        })

        return
      }

      await updateMutation.mutateAsync({
        pet: petId,
        record: id,
        data: {
          vaccine_name: payload.vaccine_name,
          administered_at: payload.administered_at,
          due_at: payload.due_at,
          notes: payload.notes ?? undefined,
        },
      })
      await invalidate()
    },
    [updateMutation, petId, invalidate, isOnline, serverItems]
  )

  const remove = useCallback(
    async (id: number) => {
      if (id < 0) {
        await cancelQueuedCreate(
          (operation) =>
            isProjectableVaccinationCreateOperation(operation, petId) &&
            pendingVaccinationNumericId(operation.localEntityId ?? operation.id) === id
        )
        return
      }

      if (!isOnline) {
        const operations = await listOperations()
        for (const operation of operations) {
          if (
            isPendingVaccinationUpdateOperation(operation, petId) &&
            isVaccinationUpdatePayload(operation.payload) &&
            operation.payload.recordId === id
          ) {
            await removeOperation(operation.id)
          }
        }

        if (
          operations.some(
            (operation) =>
              isActiveVaccinationDeleteOperation(operation, petId) &&
              isVaccinationDeletePayload(operation.payload) &&
              operation.payload.recordId === id
          )
        ) {
          return
        }

        const idempotencyKey = generateQueueId()

        await enqueueOperation({
          idempotencyKey,
          entityType: 'vaccination',
          entityId: id,
          operation: 'delete',
          payload: {
            petId,
            recordId: id,
          },
        })

        return
      }

      try {
        await deleteMutation.mutateAsync({ pet: petId, record: id })
      } catch (error) {
        if ((error as { response?: { status?: number } }).response?.status !== 422) throw error
        const choice = window.confirm(i18n.t('finance:health.deleteLinked')) ? 'delete' : 'keep'
        await deleteMutation.mutateAsync({
          pet: petId,
          record: id,
          params: { linked_transaction: choice },
        })
      }
      await invalidate()
    },
    [deleteMutation, petId, invalidate, isOnline]
  )

  const renew = useCallback(
    async (
      id: number,
      payload: {
        vaccine_name: string
        administered_at: string
        due_at?: string | null
        notes?: string | null
        finance_expense?: FinanceExpenseInput | null
      }
    ): Promise<VaccinationRecord> => {
      if (!isOnline) {
        throw new Error(VACCINATION_ONLINE_ONLY_ERROR)
      }

      const newRecord = await renewMutation.mutateAsync({
        pet: petId,
        record: id,
        data: {
          vaccine_name: payload.vaccine_name,
          administered_at: payload.administered_at,
          due_at: payload.due_at ?? undefined,
          notes: payload.notes ?? undefined,
          finance_expense: payload.finance_expense ?? undefined,
        },
      })
      await invalidate()
      return newRecord
    },
    [renewMutation, petId, invalidate, isOnline]
  )

  const reactivate = useCallback(
    async (id: number) => {
      if (!isOnline) throw new Error(VACCINATION_ONLINE_ONLY_ERROR)
      const record = serverItems.find((item) => item.id === id)
      await reactivateMutation.mutateAsync({
        pet: petId,
        record: id,
        data: { base_version: entityVersionFromRecord(record) ?? undefined },
      })
      await invalidate()
    },
    [reactivateMutation, petId, invalidate, isOnline, serverItems]
  )

  const uploadPhoto = useCallback(
    async (recordId: number, file: File): Promise<VaccinationRecord> => {
      if (!isOnline) {
        throw new Error(VACCINATION_ONLINE_ONLY_ERROR)
      }

      const updatedRecord = await uploadPhotoMutation.mutateAsync({
        pet: petId,
        record: recordId,
        data: { photo: file },
      })
      await invalidate()
      return updatedRecord
    },
    [uploadPhotoMutation, petId, invalidate, isOnline]
  )

  const deletePhoto = useCallback(
    async (recordId: number): Promise<void> => {
      if (!isOnline) {
        throw new Error(VACCINATION_ONLINE_ONLY_ERROR)
      }

      await deletePhotoMutation.mutateAsync({ pet: petId, record: recordId })
      await invalidate()
    },
    [deletePhotoMutation, petId, invalidate, isOnline]
  )

  return {
    items,
    pendingCreates,
    pendingUpdates,
    pendingDeletes,
    isPendingCreate,
    getDueDateChangeStatus,
    loading,
    error,
    status,
    setStatus,
    create,
    update,
    remove,
    renew,
    reactivate,
    reload: invalidate,
    uploadPhoto,
    deletePhoto,
  }
}
