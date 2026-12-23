import { CalendarPlus, Pencil, RefreshCw, Undo2 } from 'lucide-react'
import { formatDate } from '@/lib/format-date'
import { useTranslation } from 'react-i18next'
import { useNetworkStatus } from '@/hooks/use-network-status'
import { calculateVaccinationStatus } from '@/utils/vaccinationStatus'
import { Button } from '@/components/ui/button'
import { MediaImage } from '@/components/ui/MediaImage'
import { OfflineSyncMarker } from '@/components/offline/OfflineSyncMarker'
import { useOfflineRecordMarker } from '@/hooks/use-offline-operation-markers'
import { VaccinationForm, type VaccinationFormValues } from './VaccinationForm'
import { getVaccinationRecordPhoto, type VaccinationRecordWithId } from './vaccinationPhoto'

function VaccinationRecordMarker({ petId, recordId }: { petId: number; recordId: number }) {
  const marker = useOfflineRecordMarker('vaccination', petId, recordId)
  return <OfflineSyncMarker marker={marker} />
}

interface VaccinationRecordItemProps {
  record: VaccinationRecordWithId
  petId: number
  species?: string
  canEdit: boolean
  isEditing: boolean
  submitting: boolean
  deleting: boolean
  serverError: string | null
  onEdit: () => void
  onCancelEdit: () => void
  onUpdate: (values: VaccinationFormValues) => Promise<void>
  onDelete: () => Promise<void>
  onDeletePhoto: () => Promise<void>
  onReactivate: () => void
  onOpenPhoto: () => void
}

export function VaccinationRecordItem({
  record,
  petId,
  species,
  canEdit,
  isEditing,
  submitting,
  deleting,
  serverError,
  onEdit,
  onCancelEdit,
  onUpdate,
  onDelete,
  onDeletePhoto,
  onReactivate,
  onOpenPhoto,
}: VaccinationRecordItemProps) {
  const { t, i18n } = useTranslation(['pets', 'common'])
  const online = useNetworkStatus()
  const isCompleted = record.completed_at !== null && record.completed_at !== undefined
  const photo = getVaccinationRecordPhoto(record)
  const vaccineLabel = record.vaccine_name ?? t('common:status.unknown')

  return (
    <li className="py-2">
      {isEditing ? (
        <VaccinationForm
          completed={isCompleted}
          pendingCreate={record.id < 0}
          initial={{
            vaccine_name: record.vaccine_name ?? '',
            administered_at: record.administered_at ?? '',
            due_at: record.due_at ?? '',
            notes: record.notes ?? '',
          }}
          onSubmit={onUpdate}
          onCancel={onCancelEdit}
          onDelete={onDelete}
          deleting={deleting}
          submitting={submitting}
          serverError={serverError}
          species={species}
          existingPhotoUrl={record.photo_url}
          onDeleteExistingPhoto={onDeletePhoto}
        />
      ) : (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium [overflow-wrap:anywhere]">{vaccineLabel}</span>
              <VaccinationRecordMarker petId={petId} recordId={record.id} />
              {isCompleted && (
                <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded">
                  {t('vaccinations.renewed')}
                </span>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {formatDate(record.administered_at?.slice(0, 10), i18n.language)}
            </p>
            {record.notes && (
              <p className="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">
                {record.notes}
              </p>
            )}
            {photo && (
              <button
                type="button"
                onClick={onOpenPhoto}
                className="mt-2 h-16 w-16 overflow-hidden rounded border cursor-pointer hover:opacity-90 transition-opacity"
                aria-label={t('vaccinations.form.photoAlt')}
              >
                <MediaImage
                  src={photo.url}
                  thumbSrc={photo.thumb_url}
                  media={photo}
                  sizes="64px"
                  alt={t('vaccinations.form.photoAlt')}
                  className="h-full w-full object-cover"
                />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1">
            {canEdit && isCompleted && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1"
                onClick={onReactivate}
                disabled={submitting || !online}
              >
                <Undo2 className="h-3 w-3" />
                {t('vaccinations.reactivate')}
              </Button>
            )}
            {canEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="h-11 w-11 text-muted-foreground hover:text-foreground"
                aria-label={t('profile.editVaccination', { vaccine: vaccineLabel })}
                onClick={onEdit}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  )
}

export function UpcomingVaccination({
  record,
  petId,
  canEdit,
  onRenew,
  onExportCalendar,
}: Pick<VaccinationRecordItemProps, 'record' | 'petId' | 'canEdit'> & {
  onRenew: () => void
  onExportCalendar: () => void
}) {
  const { t, i18n } = useTranslation('pets')
  const online = useNetworkStatus()
  const overdue = calculateVaccinationStatus([record]) === 'overdue'
  const date = formatDate(record.due_at?.slice(0, 10), i18n.language)
  const vaccine = record.vaccine_name ?? ''
  return (
    <li className="flex items-center gap-1 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium [overflow-wrap:anywhere]">{vaccine}</span>
          <VaccinationRecordMarker petId={petId} recordId={record.id} />
        </div>
        <p
          className={
            overdue ? 'text-sm font-medium text-destructive' : 'text-sm text-muted-foreground'
          }
        >
          {overdue ? t('vaccinations.overdue', { date }) : t('profile.due', { date })}
        </p>
      </div>
      {canEdit && record.id > 0 && (
        <Button variant="outline" size="sm" onClick={onRenew} disabled={!online}>
          <RefreshCw className="h-3 w-3" />
          {t('vaccinations.renew')}
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-11 w-11 text-muted-foreground"
        onClick={onExportCalendar}
        aria-label={t('vaccinations.calendarExport.actionFor', { vaccine })}
        title={t('vaccinations.calendarExport.action')}
      >
        <CalendarPlus className="h-4 w-4" />
      </Button>
    </li>
  )
}
