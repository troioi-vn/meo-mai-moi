import { type ReactNode, useState } from 'react'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { HealthRecordPhotoModal } from '@/components/pet-health/HealthRecordPhotoModal'
import { useNetworkStatus } from '@/hooks/use-network-status'
import { useRevealForm } from '@/hooks/use-reveal-form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { SkeletonRows } from '@/components/ui/skeleton-layout'
import { VaccinationForm } from './VaccinationForm'
import { UpcomingVaccination, VaccinationRecordItem } from './VaccinationRecordItem'
import { VaccinationRenewDialog } from './VaccinationRenewDialog'
import { getVaccinationRecordPhoto } from './vaccinationPhoto'
import { useVaccinationSection } from './useVaccinationSection'

interface UpcomingVaccinationsSectionProps {
  petId: number
  petName: string
  canEdit: boolean
  onVaccinationChange?: () => void
  species?: string
  children?: ReactNode
}

export function UpcomingVaccinationsSection({
  petId,
  petName,
  canEdit,
  onVaccinationChange,
  species,
  children,
}: UpcomingVaccinationsSectionProps) {
  const { t } = useTranslation(['pets', 'common'])
  const section = useVaccinationSection({ petId, petName, onVaccinationChange })
  const online = useNetworkStatus()
  const [expanded, setExpanded] = useState(false)
  const records = expanded ? section.recorded : section.recorded.slice(0, 3)
  const formRef = useRevealForm(section.adding)
  const photoModalPhoto = section.photoModalRecord
    ? getVaccinationRecordPhoto(section.photoModalRecord)
    : null

  if (
    section.loading &&
    !section.adding &&
    section.editingId === null &&
    !section.renewingRecord &&
    !section.pendingPhoto
  ) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">{t('vaccinations.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <SkeletonRows />
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card className="isolate overflow-hidden">
        <CardHeader className="pb-0">
          <CardTitle className="text-lg font-semibold">{t('vaccinations.title')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {section.pendingPhoto ? (
            <div className="space-y-2">
              <p role="alert" className="text-sm">
                {t('vaccinations.form.photoFailed')}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={!online || section.submitting}
                  onClick={() => void section.retryPhoto()}
                >
                  {t('photos.retryUpload')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={section.submitting}
                  onClick={section.discardPhoto}
                >
                  {t('photos.removeSelected')}
                </Button>
              </div>
            </div>
          ) : section.adding ? (
            <div ref={formRef} className="scroll-mt-24">
              <VaccinationForm
                allowFinanceExpense
                onSubmit={section.handleCreate}
                onCancel={() => {
                  section.setAdding(false)
                  section.setServerError(null)
                }}
                submitting={section.submitting}
                serverError={section.serverError}
                species={species}
              />
            </div>
          ) : (
            <>
              {section.error && (
                <div role="alert" className="text-sm text-muted-foreground">
                  {t('vaccinations.incomplete')}
                  <Button variant="link" size="sm" onClick={() => void section.reload()}>
                    {t('common:actions.tryAgain')}
                  </Button>
                </div>
              )}
              <section>
                <h3 className="text-sm font-semibold">{t('vaccinations.upcoming')}</h3>
                {section.upcomingVaccinations.length > 0 ? (
                  <ul className="divide-y">
                    {section.upcomingVaccinations.map((record) => (
                      <UpcomingVaccination
                        key={record.id}
                        record={record}
                        petId={petId}
                        canEdit={canEdit}
                        onRenew={() => {
                          section.setRenewingRecord(record)
                        }}
                        onExportCalendar={() => void section.handleExportCalendar(record)}
                      />
                    ))}
                  </ul>
                ) : (
                  !section.error && (
                    <p className="py-2 text-sm text-muted-foreground">
                      {t('vaccinations.noUpcoming')}
                    </p>
                  )
                )}
              </section>
              <section className="border-t pt-4">
                <h3 className="text-sm font-semibold">{t('vaccinations.recorded')}</h3>
                {records.length > 0 ? (
                  <ul className="divide-y">
                    {records.map((record) => (
                      <VaccinationRecordItem
                        key={record.id}
                        record={record}
                        petId={petId}
                        species={species}
                        canEdit={canEdit}
                        isEditing={section.editingId === record.id}
                        submitting={section.submitting}
                        deleting={section.deletingId === record.id}
                        serverError={section.serverError}
                        onEdit={() => {
                          section.setEditingId(record.id)
                        }}
                        onCancelEdit={() => {
                          section.setEditingId(null)
                          section.setServerError(null)
                        }}
                        onUpdate={async (values) => {
                          await section.handleUpdate(record.id, values)
                        }}
                        onDelete={async () => {
                          await section.handleDelete(record.id)
                          section.setEditingId(null)
                        }}
                        onDeletePhoto={async () => {
                          await section.handleDeletePhoto(record.id)
                        }}
                        onReactivate={() => {
                          void section.handleReactivate(record.id)
                        }}
                        onOpenPhoto={() => {
                          section.openPhotoModal(record)
                        }}
                      />
                    ))}
                  </ul>
                ) : (
                  !section.error && (
                    <p className="py-2 text-sm text-muted-foreground">
                      {t('vaccinations.noHistory')}
                    </p>
                  )
                )}
                {section.recorded.length > 3 && (
                  <Button
                    variant="link"
                    className="px-0"
                    aria-expanded={expanded}
                    onClick={() => {
                      setExpanded(!expanded)
                    }}
                  >
                    {expanded
                      ? t('common:actions.showLess')
                      : t('vaccinations.showAll', { total: section.recorded.length })}
                  </Button>
                )}
              </section>

              {canEdit && (
                <Button
                  variant="outline"
                  className="w-full mt-3"
                  onClick={() => {
                    section.setAdding(true)
                  }}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  {t('vaccinations.addVaccinationEntry')}
                </Button>
              )}
            </>
          )}
          {children}
        </CardContent>
      </Card>

      <VaccinationRenewDialog
        record={section.renewingRecord}
        species={species}
        submitting={section.submitting}
        serverError={section.serverError}
        onSubmit={section.handleRenew}
        onClose={section.closeRenewDialog}
      />

      {section.photoModalRecord && photoModalPhoto && (
        <HealthRecordPhotoModal
          photos={[photoModalPhoto]}
          open={section.photoModalOpen}
          onOpenChange={section.setPhotoModalOpen}
          initialIndex={0}
          canDelete={canEdit && online && !section.photoModalRecord.completed_at}
          onDelete={async () => {
            const recordId = section.photoModalRecord?.id
            if (recordId == null) return
            await section.handleDeletePhoto(recordId)
          }}
        />
      )}
    </>
  )
}
