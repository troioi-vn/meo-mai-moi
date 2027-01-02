import { useNetworkStatus } from '@/hooks/use-network-status'
import React, { useRef, useState } from 'react'
import { addMonths, addWeeks, format, isValid, parseISO } from 'date-fns'
import { useController, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { YearMonthDatePicker } from '@/components/ui/YearMonthDatePicker'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { ImagePlus, Trash2, Undo2, X } from 'lucide-react'
import { useMediaUpload } from '@/hooks/use-media-upload'
import { MediaImage } from '@/components/ui/MediaImage'
import {
  FinanceExpenseFields,
  type FinanceExpenseInput,
} from '@/components/finance/FinanceExpenseFields'
import { useDirtyFormState } from '@/hooks/use-app-update'
import { getLocalToday } from '@/lib/format-date'

export interface VaccinationFormValues {
  vaccine_name: string
  administered_at: string
  due_at?: string | null
  notes?: string | null
  photo?: File | null
  finance_expense?: FinanceExpenseInput | null
}

interface VaccinationFields {
  vaccine_name: string
  administered_at: string
  due_at: string
  interval: string
  unit: string
  notes: string
}

// Normalize date string to YYYY-MM-DD format for HTML date input
const normalizeDate = (dateStr: string | undefined | null, defaultDate?: string): string => {
  if (!dateStr) return defaultDate ?? ''
  // If already in YYYY-MM-DD format, return as-is
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr
  // Otherwise parse and convert
  const d = new Date(dateStr)
  return d.toISOString().split('T')[0] ?? ''
}

function intervalUnit(locale: string, amount: string, unit: string) {
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' })
    .formatToParts(Number(amount))
    .find((part) => part.type === 'unit')?.value
}

function intervalDate(given: string, amount: string, unit: string) {
  const count = Number(amount)
  if (!given || !/^\d+$/.test(amount) || !Number.isSafeInteger(count) || count < 1) return ''
  const date = parseISO(given)
  const next =
    unit === 'weeks'
      ? addWeeks(date, count)
      : addMonths(date, unit === 'years' ? count * 12 : count)
  return isValid(next) && next.getFullYear() <= 9999 ? format(next, 'yyyy-MM-dd') : ''
}

export const VaccinationForm: React.FC<{
  initial?: Partial<VaccinationFormValues>
  onSubmit: (values: VaccinationFormValues) => Promise<void>
  onCancel: () => void
  submitting?: boolean
  serverError?: string | null
  species?: string
  completed?: boolean
  onReactivate?: () => void
  pendingCreate?: boolean
  renewing?: boolean
  /** Existing photo URL for the record being edited */
  existingPhotoUrl?: string | null
  /** Called to delete the existing photo from the server */
  onDeleteExistingPhoto?: () => Promise<void>
  /** Called to delete the entire vaccination record */
  onDelete?: () => Promise<void>
  /** Whether a delete operation is in progress */
  deleting?: boolean
  allowFinanceExpense?: boolean
}> = ({
  initial,
  onSubmit,
  onCancel,
  submitting,
  serverError,
  species,
  completed = false,
  onReactivate,
  pendingCreate = false,
  renewing = false,
  existingPhotoUrl,
  onDeleteExistingPhoto,
  onDelete,
  deleting,
  allowFinanceExpense = false,
}) => {
  const { t, i18n } = useTranslation(['pets', 'common'])
  const formId = React.useId()
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const suggestions =
    species === 'dog'
      ? [
          t('vaccinations.names.rabies'),
          'DHPP (DAPP)',
          t('vaccinations.names.leptospirosis'),
          'Bordetella',
          t('vaccinations.names.influenza'),
          t('vaccinations.names.lyme'),
        ]
      : [
          t('vaccinations.names.rabies'),
          'FVRCP',
          t('vaccinations.names.felv'),
          'Chlamydia felis',
          'Bordetella',
        ]
  const {
    register,
    control,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { isDirty, errors },
  } = useForm<VaccinationFields>({
    defaultValues: {
      vaccine_name: initial?.vaccine_name ?? '',
      administered_at: normalizeDate(initial?.administered_at, getLocalToday()),
      due_at: normalizeDate(initial?.due_at),
      interval: '',
      unit: 'months',
      notes: initial?.notes ?? '',
    },
  })
  const { field: administered } = useController({
    control,
    name: 'administered_at',
    rules: { required: t('vaccinations.validation.administeredDateRequired') },
  })
  const { field: savedDate } = useController({
    control,
    name: 'due_at',
    rules: {
      validate: (value, fields) =>
        Boolean(fields.interval) ||
        !value ||
        value >= fields.administered_at ||
        t('vaccinations.validation.dueDateAfterAdministered'),
    },
  })
  const [showInterval, setShowInterval] = useState(false)
  const [interval, unit] = useWatch({ control, name: ['interval', 'unit'] })
  const dueAt = interval ? intervalDate(administered.value, interval, unit) : savedDate.value
  const chooseDate = (date: string) => {
    setValue('interval', '', { shouldDirty: true })
    setValue('unit', 'months', { shouldDirty: true })
    setShowInterval(false)
    savedDate.onChange(date)
    clearErrors(['due_at', 'interval'])
  }
  const [photo, setPhoto] = useState<File | null>(null)
  const [financeExpense, setFinanceExpense] = useState<FinanceExpenseInput | null>(null)
  const isOnline = useNetworkStatus()
  const photoUnavailable = !isOnline || pendingCreate
  const blocked =
    (!isOnline && (renewing || financeExpense !== null)) || (photoUnavailable && photo !== null)
  const photoInputRef = useRef<HTMLInputElement>(null)
  useDirtyFormState(isDirty || photo !== null || financeExpense !== null)
  const {
    selectFiles,
    previews,
    reset: resetMediaUpload,
  } = useMediaUpload({
    limitKey: 'vaccinationPhoto',
    mode: 'deferred',
    onSelectDeferred: (files) => {
      setPhoto(files[0] ?? null)
    },
  })
  const [existingPhotoVisible, setExistingPhotoVisible] = useState(Boolean(existingPhotoUrl))
  const [viewingPhoto, setViewingPhoto] = useState(false)
  const [deletingExistingPhoto, setDeletingExistingPhoto] = useState(false)
  const submit = handleSubmit(async (values) => {
    if (blocked) return
    await onSubmit({
      vaccine_name: values.vaccine_name,
      administered_at: values.administered_at,
      due_at: dueAt || null,
      notes: values.notes.trim() || null,
      photo: photo ?? undefined,
      finance_expense: financeExpense,
    })
  })

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      selectFiles(e.target.files)
    }
    e.target.value = ''
  }

  const handleRemovePhoto = () => {
    setPhoto(null)
    resetMediaUpload()
    if (photoInputRef.current) photoInputRef.current.value = ''
  }

  const handleDeleteExistingPhoto = async () => {
    if (!onDeleteExistingPhoto || photoUnavailable) return
    setDeletingExistingPhoto(true)
    try {
      await onDeleteExistingPhoto()
      setExistingPhotoVisible(false)
    } finally {
      setDeletingExistingPhoto(false)
    }
  }

  const photoPreview = previews[0]?.url ?? null

  return (
    <form
      onSubmit={(e) => {
        void submit(e)
      }}
      className="space-y-3"
      noValidate
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium" htmlFor={formId}>
            {t('vaccinations.form.vaccineLabel')}
          </label>
          <input
            type="text"
            id={formId}
            list={formId + '-names'}
            {...register('vaccine_name', {
              validate: (value) =>
                value.trim().length > 0 || t('vaccinations.validation.vaccineNameRequired'),
            })}
            className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
            placeholder={t('vaccinations.form.vaccinePlaceholder')}
          />
          <datalist id={formId + '-names'}>
            {suggestions.map((vaccine) => (
              <option key={vaccine} value={vaccine} />
            ))}
          </datalist>
          {errors.vaccine_name && (
            <p className="text-xs text-destructive mt-1">{errors.vaccine_name.message}</p>
          )}
        </div>
        <div>
          <label className="block text-sm font-medium">
            {t('vaccinations.form.administeredOn')}
          </label>
          <div className="mt-1">
            <YearMonthDatePicker
              value={administered.value}
              onChange={administered.onChange}
              placeholder={t('vaccinations.form.selectDate')}
              className="w-full"
            />
          </div>
          {errors.administered_at && (
            <p className="text-xs text-destructive mt-1">{errors.administered_at.message}</p>
          )}
        </div>
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium" htmlFor={formId + '-due'}>
            {t('vaccinations.form.dueAt')}{' '}
            <span className="text-muted-foreground">({t('vaccinations.form.optional')})</span>
          </label>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <div className="min-w-40 flex-1">
              <YearMonthDatePicker
                id={formId + '-due'}
                value={dueAt}
                onChange={chooseDate}
                placeholder={t('vaccinations.form.selectDate')}
                allowFuture
              />
            </div>
            {dueAt && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('vaccinations.form.clearDueDate')}
                title={t('vaccinations.form.clearDueDate')}
                onClick={() => {
                  chooseDate('')
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
            {!showInterval && (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="px-0"
                onClick={() => {
                  setShowInterval(true)
                }}
              >
                {t('vaccinations.form.useInterval')}
              </Button>
            )}
          </div>
          {showInterval && (
            <div className="mt-2 flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                placeholder="#"
                aria-label={t('vaccinations.form.interval')}
                {...register('interval', {
                  validate: (value, fields) =>
                    !value ||
                    Boolean(intervalDate(fields.administered_at, value, fields.unit)) ||
                    t('vaccinations.validation.interval'),
                  deps: ['due_at'],
                })}
                className="w-16 rounded-md border px-3 py-2 text-sm"
              />
              <select
                aria-label={t('vaccinations.form.unit')}
                {...register('unit', { deps: ['interval'] })}
                className="rounded-md border bg-background px-2 py-2 text-sm"
              >
                <option value="weeks">{intervalUnit(i18n.language, interval, 'week')}</option>
                <option value="months">{intervalUnit(i18n.language, interval, 'month')}</option>
                <option value="years">{intervalUnit(i18n.language, interval, 'year')}</option>
              </select>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  chooseDate(savedDate.value)
                }}
              >
                {t('common:actions.cancel')}
              </Button>
            </div>
          )}
          {errors.interval || errors.due_at ? (
            <p className="mt-1 text-xs text-destructive">
              {errors.interval?.message ?? errors.due_at?.message}
            </p>
          ) : (
            !completed &&
            dueAt && (
              <p className="mt-1 text-xs text-muted-foreground">
                {dueAt < today ? t('vaccinations.form.past') : t('vaccinations.form.reminder')}
              </p>
            )
          )}
        </div>
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium">{t('vaccinations.form.notes')}</label>
          <textarea
            {...register('notes')}
            className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
            rows={3}
          />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">
          {t('vaccinations.form.photo')}{' '}
          <span className="text-muted-foreground">({t('vaccinations.form.optional')})</span>
        </label>
        <div className="flex items-center gap-3">
          {/* Existing photo (when editing a record that has one) */}
          {existingPhotoVisible && existingPhotoUrl && (
            <div className="relative inline-block">
              <button
                type="button"
                onClick={() => {
                  setViewingPhoto(true)
                }}
                className="w-20 h-20 overflow-hidden rounded border cursor-pointer hover:opacity-90 transition-opacity"
              >
                <MediaImage
                  src={existingPhotoUrl}
                  thumbSrc={existingPhotoUrl}
                  alt={t('vaccinations.form.photoAlt')}
                  className="w-full h-full object-cover"
                />
              </button>
              {onDeleteExistingPhoto && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <button
                      type="button"
                      className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-0.5 hover:bg-destructive/90"
                      disabled={deletingExistingPhoto || photoUnavailable}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{t('vaccinations.deletePhoto.title')}</AlertDialogTitle>
                      <AlertDialogDescription>
                        {t('vaccinations.deletePhoto.description')}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>{t('common:actions.cancel')}</AlertDialogCancel>
                      <AlertDialogAction
                        disabled={photoUnavailable}
                        onClick={() => {
                          void handleDeleteExistingPhoto()
                        }}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        {t('common:actions.delete')}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          )}
          {/* New photo preview (just selected) */}
          {photoPreview && (
            <div className="relative inline-block">
              <MediaImage
                src={photoPreview}
                thumbSrc={photoPreview}
                alt={t('vaccinations.form.selectedPhotoAlt')}
                className="w-20 h-20 object-cover rounded border"
              />
              <button
                type="button"
                aria-label={t('photos.removeSelected')}
                onClick={handleRemovePhoto}
                className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-0.5 hover:bg-destructive/90"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
          {/* Attach button (show when no new photo selected) */}
          {!photoPreview && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={photoUnavailable}
              onClick={() => photoInputRef.current?.click()}
            >
              <ImagePlus className="h-3 w-3 mr-1" />
              {existingPhotoVisible && existingPhotoUrl
                ? t('vaccinations.form.replacePhoto')
                : t('vaccinations.form.attachPhoto')}
            </Button>
          )}
        </div>
        {photoUnavailable && (
          <p className="mt-1 text-xs text-muted-foreground">
            {photo && !renewing
              ? t('vaccinations.form.photoReconnect')
              : t('vaccinations.form.photoOffline')}
          </p>
        )}
        <input
          disabled={photoUnavailable}
          ref={photoInputRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoSelect}
          className="hidden"
        />
      </div>

      {/* Full-size photo viewer */}
      {existingPhotoUrl && (
        <Dialog open={viewingPhoto} onOpenChange={setViewingPhoto}>
          <DialogContent className="max-w-3xl p-0 overflow-x-hidden bg-black border-none">
            <DialogHeader className="sr-only">
              <DialogTitle>{t('vaccinations.form.viewPhotoTitle')}</DialogTitle>
              <DialogDescription>{t('vaccinations.form.viewPhotoDescription')}</DialogDescription>
            </DialogHeader>
            <div className="flex items-center justify-center min-h-[50vh] bg-black">
              <MediaImage
                src={existingPhotoUrl}
                thumbSrc={existingPhotoUrl}
                alt={t('vaccinations.form.photoAlt')}
                className="w-full h-auto max-h-[85vh] object-contain"
                fit="contain"
                loading="eager"
              />
            </div>
          </DialogContent>
        </Dialog>
      )}
      {serverError && <p className="text-sm text-destructive">{serverError}</p>}
      {allowFinanceExpense && (
        <FinanceExpenseFields value={financeExpense} onChange={setFinanceExpense} />
      )}
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={Boolean(submitting) || Boolean(deleting) || blocked}>
          {submitting ? t('vaccinations.form.saving') : t('vaccinations.form.save')}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={Boolean(submitting) || Boolean(deleting)}
        >
          {t('common:actions.cancel')}
        </Button>
        {onDelete && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto text-destructive hover:text-destructive hover:bg-destructive/10"
                disabled={Boolean(submitting) || Boolean(deleting)}
              >
                <Trash2 className="h-4 w-4 mr-1" />
                {t('common:actions.delete')}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('vaccinations.deleteRecord.title')}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t('vaccinations.deleteRecord.description')}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('common:actions.cancel')}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    void onDelete()
                  }}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {t('common:actions.delete')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
      {completed && onReactivate && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onReactivate}
          disabled={Boolean(submitting) || Boolean(deleting) || !isOnline}
        >
          <Undo2 className="h-3 w-3" />
          {t('vaccinations.reactivate')}
        </Button>
      )}
    </form>
  )
}
