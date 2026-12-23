import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDirtyFormState } from '@/hooks/use-app-update'
import { useVaccinations } from '@/hooks/useVaccinations'
import { toast } from '@/lib/i18n-toast'
import { getUpcomingVaccinations } from '@/utils/vaccinationStatus'
import {
  buildVaccinationReminderIcs,
  createVaccinationReminderFilename,
  isLikelyMobileDevice,
  presentIcsFile,
} from '@/utils/vaccinationCalendar'
import type { VaccinationFormValues } from './VaccinationForm'
import type { VaccinationRecordWithId } from './vaccinationPhoto'

interface UseVaccinationSectionOptions {
  petId: number
  petName: string
  onVaccinationChange?: () => void
}

export function useVaccinationSection({
  petId,
  petName,
  onVaccinationChange,
}: UseVaccinationSectionOptions) {
  const { t } = useTranslation(['pets', 'common'])
  const {
    items,
    loading,
    create,
    update,
    remove,
    renew,
    reactivate,
    error,
    reload,
    uploadPhoto,
    deletePhoto,
  } = useVaccinations(petId, 'all', { allPages: true })

  const typedItems = items.filter(
    (item): item is VaccinationRecordWithId => typeof item.id === 'number'
  )

  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [renewingRecord, setRenewingRecord] = useState<VaccinationRecordWithId | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [photoModalOpen, setPhotoModalOpen] = useState(false)
  const [photoModalRecord, setPhotoModalRecord] = useState<VaccinationRecordWithId | null>(null)

  const upcomingVaccinations = getUpcomingVaccinations(typedItems)
  const recorded = typedItems.sort((a, b) =>
    (b.administered_at ?? '').slice(0, 10).localeCompare((a.administered_at ?? '').slice(0, 10))
  )

  const notifyChange = () => {
    onVaccinationChange?.()
  }

  const clearFormState = () => {
    setServerError(null)
  }

  const [pendingPhoto, setPendingPhoto] = useState<{ id: number; file: File } | null>(null)
  useDirtyFormState(pendingPhoto !== null)

  // A photo is a separate request. Never repeat the dose or expense to retry it.
  const savePhoto = async (id: number, file: File) => {
    try {
      await uploadPhoto(id, file)
      setPendingPhoto(null)
    } catch {
      setPendingPhoto({ id, file })
    }
  }

  const retryPhoto = async () => {
    if (!pendingPhoto) return
    setSubmitting(true)
    try {
      await savePhoto(pendingPhoto.id, pendingPhoto.file)
    } finally {
      setSubmitting(false)
    }
  }

  const handleCreate = async ({ photo, ...values }: VaccinationFormValues) => {
    setServerError(null)
    setSubmitting(true)
    try {
      const record = await create(values)
      if (photo && record.id) await savePhoto(record.id, photo)
      setAdding(false)
      notifyChange()
    } catch {
      setServerError(t('vaccinations.saveError'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleUpdate = async (id: number, { photo, ...values }: VaccinationFormValues) => {
    setServerError(null)
    setSubmitting(true)
    try {
      await update(id, values)
      if (photo) await savePhoto(id, photo)
      setEditingId(null)
      toast.success('pets:vaccinations.updateSuccess')
      notifyChange()
    } catch {
      setServerError(t('vaccinations.updateError'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number) => {
    setDeletingId(id)
    try {
      await remove(id)
      toast.success('pets:vaccinations.deleteSuccess')
      notifyChange()
    } catch {
      toast.error('pets:vaccinations.deleteError')
    } finally {
      setDeletingId(null)
    }
  }

  const handleRenew = async ({ photo, ...values }: VaccinationFormValues) => {
    if (!renewingRecord) return
    setServerError(null)
    setSubmitting(true)
    try {
      const record = await renew(renewingRecord.id, values)
      if (photo && record.id) await savePhoto(record.id, photo)
      setRenewingRecord(null)
      toast.success('pets:vaccinations.renewSuccess')
      notifyChange()
    } catch {
      setServerError(t('vaccinations.renewError'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleReactivate = async (id: number) => {
    setSubmitting(true)
    try {
      await reactivate(id)
      toast.success('pets:vaccinations.reactivateSuccess')
      notifyChange()
    } catch {
      toast.error('pets:vaccinations.reactivateError')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeletePhoto = async (recordId: number) => {
    try {
      await deletePhoto(recordId)
      toast.success('pets:medical.photoDeleteSuccess')
      notifyChange()
    } catch {
      toast.error('pets:medical.photoDeleteError')
    }
  }

  const handleExportCalendar = async (record: VaccinationRecordWithId) => {
    if (!record.due_at) {
      toast.error('pets:vaccinations.calendarExport.missingDueDate', { duration: 4000 })
      return
    }

    try {
      const vaccineName = record.vaccine_name ?? t('common:status.unknown')
      const icsContent = buildVaccinationReminderIcs({
        petId,
        petName,
        vaccinationId: record.id,
        vaccineName,
        dueAt: record.due_at,
        notes: record.notes,
      })
      const filename = createVaccinationReminderFilename({
        petName,
        vaccineName,
        dueAt: record.due_at,
      })

      const result = await presentIcsFile(icsContent, filename, {
        preferOpen: isLikelyMobileDevice(),
      })

      if (result !== 'cancelled') {
        toast.success('pets:vaccinations.calendarExport.success', { duration: 3000 })
      }
    } catch {
      toast.error('pets:vaccinations.calendarExport.error', { duration: 4000 })
    }
  }

  const openPhotoModal = (record: VaccinationRecordWithId) => {
    setPhotoModalRecord(record)
    setPhotoModalOpen(true)
  }

  const closeRenewDialog = () => {
    setRenewingRecord(null)
    clearFormState()
  }

  return {
    loading,
    adding,
    setAdding,
    editingId,
    setEditingId,
    renewingRecord,
    setRenewingRecord,
    serverError,
    setServerError,
    deletingId,
    submitting,
    error,
    reload,
    photoModalOpen,
    setPhotoModalOpen,
    photoModalRecord,
    upcomingVaccinations,
    recorded,
    pendingPhoto,
    retryPhoto,
    discardPhoto: () => {
      setPendingPhoto(null)
    },
    handleCreate,
    handleUpdate,
    handleDelete,
    handleRenew,
    handleReactivate,
    handleDeletePhoto,
    handleExportCalendar,
    openPhotoModal,
    closeRenewDialog,
  }
}
