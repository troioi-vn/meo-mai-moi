import { useEffect, useEffectEvent, useMemo, useState, useSyncExternalStore } from 'react'
import { isAxiosError } from 'axios'
import { useInputsChanged } from '@/hooks/use-inputs-changed'
import type {
  Habit,
  HabitPetSummary,
  HabitValueType,
  PostHabitsBody,
  PutHabitsHabitBody,
} from '@/api/generated/model'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  getBrowserGmtTimeZone,
  getGmtTimeZoneForValue,
  getSupportedTimeZones,
} from '@/lib/habit-timezone'
import { Switch } from '@/components/ui/switch'
import { useTranslation } from 'react-i18next'
import { entityVersionFromRecord } from '@/offline/entity-version'
import { useNetworkStatus } from '@/hooks/use-network-status'

import { OfflineSyncIssues } from '@/components/layout/OfflineSyncIssues'
import type { OfflineOperation } from '@/offline/operations'

interface HabitFormDialogProps {
  blockedUpdate?: OfflineOperation
  onRetrySync?: (operation: OfflineOperation) => void
  open: boolean
  onOpenChange: (open: boolean) => void
  ownedPets: HabitPetSummary[]
  initialHabit?: Habit | null
  allowPetSelection?: boolean
  canArchive?: boolean
  canDelete?: boolean
  archiveDisabled?: boolean
  deleteDisabled?: boolean
  onArchive?: () => void | Promise<void>
  onDelete?: (dirty: boolean) => void
  onSubmit: (payload: PostHabitsBody | PutHabitsHabitBody, baseVersion?: string) => Promise<void>
}

interface FormState {
  name: string
  timezone: string
  value_type: HabitValueType
  scale_min: string
  scale_max: string
  day_summary_mode: NonNullable<Habit['day_summary_mode']>
  share_with_coowners: boolean
  reminder_enabled: boolean
  reminder_time: string
  reminder_weekdays: number[]
  pet_ids: number[]
}

const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]
const TIME_ZONE_OPTIONS = getSupportedTimeZones()

const serializeHabitFormState = (form: FormState) =>
  JSON.stringify({
    ...form,
    reminder_weekdays: [...form.reminder_weekdays].sort((left, right) => left - right),
    pet_ids: [...form.pet_ids].sort((left, right) => left - right),
  })

function habitPayload(form: FormState, initial: FormState | null, allowPetSelection: boolean) {
  const data: PutHabitsHabitBody = {}
  if (form.name !== initial?.name) data.name = form.name.trim()
  if (form.timezone !== initial?.timezone) data.timezone = form.timezone
  if (form.day_summary_mode !== initial?.day_summary_mode)
    data.day_summary_mode = form.day_summary_mode
  if (form.share_with_coowners !== initial?.share_with_coowners)
    data.share_with_coowners = form.share_with_coowners

  // The server validates bounds and reminders as groups.
  if (form.scale_min !== initial?.scale_min || form.scale_max !== initial.scale_max) {
    data.scale_min = form.value_type === 'integer_scale' ? Number(form.scale_min) : null
    data.scale_max = form.value_type === 'integer_scale' ? Number(form.scale_max) : null
  }
  if (
    form.reminder_enabled !== initial?.reminder_enabled ||
    form.reminder_time !== initial.reminder_time ||
    form.reminder_weekdays.join() !== initial.reminder_weekdays.join()
  ) {
    data.reminder_enabled = form.reminder_enabled
    data.reminder_time = form.reminder_enabled ? form.reminder_time : null
    data.reminder_weekdays = form.reminder_enabled ? form.reminder_weekdays : []
  }
  if (!initial) return { ...data, value_type: form.value_type, pet_ids: form.pet_ids }
  if (
    allowPetSelection &&
    (form.pet_ids.length !== initial.pet_ids.length ||
      form.pet_ids.some((id) => !initial.pet_ids.includes(id)))
  )
    data.pet_ids = form.pet_ids
  return data
}

const phoneQuery = '(width < 48rem)'

function subscribeToPhoneWidth(notify: () => void) {
  const media = window.matchMedia(phoneQuery)
  media.addEventListener('change', notify)
  return () => {
    media.removeEventListener('change', notify)
  }
}

export function HabitFormDialog(props: HabitFormDialogProps) {
  const {
    open,
    onOpenChange,
    ownedPets,
    initialHabit,
    blockedUpdate,
    onRetrySync,
    allowPetSelection = true,
    canArchive = false,
    canDelete = false,
    archiveDisabled = false,
    deleteDisabled = false,
    onArchive,
    onDelete,
    onSubmit,
  } = props
  const { t } = useTranslation('habits')
  const [step, setStep] = useState(1)
  const phone = useSyncExternalStore(
    subscribeToPhoneWidth,
    () => window.matchMedia(phoneQuery).matches
  )
  const [retryCreate, setRetryCreate] = useState<PostHabitsBody | PutHabitsHabitBody>()
  const [finished, setFinished] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const isOnline = useNetworkStatus()
  const [error, setError] = useState<string | null>(null)
  const [sourceHabit, setSourceHabit] = useState(initialHabit)
  const [form, setForm] = useState<FormState>({
    name: '',
    timezone: getBrowserGmtTimeZone(),
    value_type: 'yes_no',
    scale_min: '1',
    scale_max: '10',
    day_summary_mode: 'average_scored_pets',
    share_with_coowners: false,
    reminder_enabled: false,
    reminder_time: '20:00',
    reminder_weekdays: [...ALL_WEEKDAYS],
    pet_ids: [],
  })
  const [initialForm, setInitialForm] = useState(form)

  const isEditing = Boolean(initialHabit?.id)
  const createOffline = !isEditing && !isOnline
  const canGoToPetStep = allowPetSelection && !isEditing
  const showInlinePetSelection = isEditing && allowPetSelection
  const dirty = serializeHabitFormState(form) !== serializeHabitFormState(initialForm)
  const syncIssue = blockedUpdate?.status === 'failed' || blockedUpdate?.status === 'conflicted'
  const busy = submitting || archiveDisabled || deleteDisabled

  const formInputsChanged = useInputsChanged([initialHabit?.id, open])
  if (
    open &&
    (formInputsChanged || (!finished && !dirty && !busy && sourceHabit !== initialHabit))
  ) {
    setStep(1)
    setError(null)
    setSubmitting(false)
    setFinished(false)
    setRetryCreate(undefined)
    setConfirmArchive(false)
    const nextForm: FormState = {
      name: initialHabit?.name ?? '',
      timezone: getGmtTimeZoneForValue(initialHabit?.timezone),
      value_type: initialHabit?.value_type ?? 'yes_no',
      scale_min: String(initialHabit?.scale_min ?? 1),
      scale_max: String(initialHabit?.scale_max ?? 10),
      day_summary_mode: initialHabit?.day_summary_mode ?? 'average_scored_pets',
      share_with_coowners: Boolean(initialHabit?.share_with_coowners),
      reminder_enabled: Boolean(initialHabit?.reminder_enabled),
      reminder_time: initialHabit?.reminder_time ?? '20:00',
      reminder_weekdays: initialHabit?.reminder_weekdays?.length
        ? initialHabit.reminder_weekdays
        : [...ALL_WEEKDAYS],
      pet_ids: (initialHabit?.pets ?? []).map((pet) => pet.id ?? 0).filter(Boolean),
    }

    setForm(nextForm)
    setInitialForm(nextForm)
    setSourceHabit(initialHabit)
  }

  // Unregister the busy/dirty guard before a successful edit steps back in history.
  const closeAfterSave = useEffectEvent(() => {
    onOpenChange(false)
  })
  useEffect(() => {
    if (finished && open) closeAfterSave()
  }, [finished, open])

  const weekdayLabels = useMemo(
    () => [
      t('weekdays.sun'),
      t('weekdays.mon'),
      t('weekdays.tue'),
      t('weekdays.wed'),
      t('weekdays.thu'),
      t('weekdays.fri'),
      t('weekdays.sat'),
    ],
    [t]
  )

  const toggleWeekday = (weekday: number, checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      reminder_weekdays: checked
        ? [...prev.reminder_weekdays, weekday].sort((a, b) => a - b)
        : prev.reminder_weekdays.filter((item) => item !== weekday),
    }))
  }

  const togglePet = (petId: number, checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      pet_ids: checked ? [...prev.pet_ids, petId] : prev.pet_ids.filter((id) => id !== petId),
    }))
  }

  const handleContinue = () => {
    if (!form.name.trim()) {
      setError(t('form.errors.nameRequired'))
      return
    }

    if (form.value_type === 'integer_scale' && Number(form.scale_min) >= Number(form.scale_max)) {
      setError(t('form.errors.invalidRange'))
      return
    }

    if (form.reminder_enabled && !form.reminder_time) {
      setError(t('form.errors.reminderTimeRequired'))
      return
    }

    if (form.reminder_enabled && form.reminder_weekdays.length === 0) {
      setError(t('form.errors.weekdayRequired'))
      return
    }

    setError(null)
    if (canGoToPetStep) {
      setStep(2)
    }
  }

  const handleSubmit = async () => {
    if (busy || createOffline || blockedUpdate) return
    if ((allowPetSelection || !isEditing) && form.pet_ids.length === 0) {
      setError(t('form.errors.petRequired'))
      return
    }

    setError(null)
    setSubmitting(true)
    const payload =
      retryCreate ?? habitPayload(form, isEditing ? initialForm : null, allowPetSelection)
    try {
      await onSubmit(payload, entityVersionFromRecord(sourceHabit ?? undefined))
      setFinished(true)
    } catch (error) {
      const status = isAxiosError(error) ? error.response?.status : undefined
      if (!isEditing) {
        // An uncertain POST must be retried with exactly the same body, including value_type.
        const uncertain = !status || status >= 500 || status === 425 || status === 408
        setRetryCreate(uncertain ? payload : undefined)
        setError(uncertain ? t('form.errors.retryCreate') : t('common:errors.generic'))
        return
      }
      setError(status === 409 ? t('form.errors.conflict') : t('common:errors.generic'))
    } finally {
      setSubmitting(false)
    }
  }

  const archive = async () => {
    if (!isOnline || busy) return
    setError(null)
    try {
      await onArchive?.()
      setFinished(true)
    } catch {
      setError(t('common:errors.generic'))
    }
  }

  const actions =
    isEditing && (canArchive || canDelete) ? (
      <div className="mt-5 flex flex-wrap gap-2 border-t pt-4 max-md:[&_button]:min-h-11 md:mt-0 md:mr-auto md:border-0 md:pt-0">
        {canDelete && (
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              onDelete?.(dirty)
            }}
            disabled={busy || !isOnline}
          >
            {t('delete')}
          </Button>
        )}
        {canArchive && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (dirty) setConfirmArchive(true)
              else void archive()
            }}
            disabled={busy || !isOnline}
          >
            {t('archive')}
          </Button>
        )}
      </div>
    ) : null

  const editor = (
    <ResponsiveDialog
      open={open && !finished}
      onOpenChange={onOpenChange}
      routeDriven={isEditing}
      title={isEditing ? t('form.editTitle') : t('form.createTitle')}
      description={canGoToPetStep ? t('form.stepDescription', { step }) : t('form.editDescription')}
      className="sm:max-w-xl"
      dirty={dirty}
      busy={busy}
      footer={
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {!phone && actions}
          <div className="flex justify-end gap-2 [&>button]:max-md:flex-1">
            {step === 2 && !retryCreate && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setStep(1)
                }}
              >
                {t('common:actions.back')}
              </Button>
            )}
            {step === 1 && canGoToPetStep ? (
              <Button type="button" onClick={handleContinue}>
                {t('common:actions.continue')}
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={busy || createOffline || Boolean(blockedUpdate)}
              >
                {submitting
                  ? t('form.saving')
                  : retryCreate
                    ? t('common:status.retryConnection')
                    : isEditing
                      ? t('form.save')
                      : t('form.create')}
              </Button>
            )}
          </div>
        </div>
      }
    >
      {blockedUpdate && (
        <div role="status" className="flex items-center gap-2 text-sm">
          {syncIssue ? t('form.syncIssue') : t('form.waitingToSync')}
          {blockedUpdate.status === 'pending' && isOnline && onRetrySync && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onRetrySync(blockedUpdate)
              }}
            >
              {t('common:status.retryConnection')}
            </Button>
          )}
          {syncIssue && <OfflineSyncIssues issues={[blockedUpdate]} />}
        </div>
      )}
      {step === 1 && (
        <fieldset disabled={Boolean(blockedUpdate)} className="min-w-0 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="habit-name">{t('form.name')}</Label>
            <Input
              id="habit-name"
              value={form.name}
              onChange={(event) => {
                setForm((prev) => ({ ...prev, name: event.target.value }))
              }}
              placeholder={t('form.namePlaceholder')}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="habit-timezone">{t('form.timezone')}</Label>
            <Select
              value={form.timezone}
              onValueChange={(value) => {
                setForm((prev) => ({ ...prev, timezone: value }))
              }}
            >
              <SelectTrigger id="habit-timezone">
                <SelectValue placeholder={t('form.timezonePlaceholder')} />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {TIME_ZONE_OPTIONS.map((timeZone) => (
                  <SelectItem key={timeZone.value} value={timeZone.value}>
                    {timeZone.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">{t('form.timezoneHint')}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="habit-type">{t('form.type')}</Label>
            {isEditing ? (
              <Input id="habit-type" value={t(`types.${form.value_type}`)} readOnly />
            ) : (
              <Select
                value={form.value_type}
                onValueChange={(value) => {
                  setForm((prev) => ({ ...prev, value_type: value as HabitValueType }))
                }}
              >
                <SelectTrigger id="habit-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes_no">{t('types.yes_no')}</SelectItem>
                  <SelectItem value="integer_scale">{t('types.integer_scale')}</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>

          {form.value_type === 'integer_scale' && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="scale-min">{t('form.scaleMin')}</Label>
                  <Input
                    id="scale-min"
                    type="number"
                    value={form.scale_min}
                    onChange={(event) => {
                      setForm((prev) => ({ ...prev, scale_min: event.target.value }))
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="scale-max">{t('form.scaleMax')}</Label>
                  <Input
                    id="scale-max"
                    type="number"
                    value={form.scale_max}
                    onChange={(event) => {
                      setForm((prev) => ({ ...prev, scale_max: event.target.value }))
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t('form.squareValue')}</Label>
                <Select
                  value={form.day_summary_mode}
                  onValueChange={(value) => {
                    setForm((prev) => ({
                      ...prev,
                      day_summary_mode: value as FormState['day_summary_mode'],
                    }))
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="average_scored_pets">
                      {t('summaryModes.average_scored_pets')}
                    </SelectItem>
                    <SelectItem value="average_all_pets">
                      {t('summaryModes.average_all_pets')}
                    </SelectItem>
                    <SelectItem value="sum">{t('summaryModes.sum')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <Label htmlFor="habit-share" className="text-base">
                {t('form.share')}
              </Label>
              <div id="habit-share-hint" className="text-sm text-muted-foreground">
                {t('form.shareHint')}
              </div>
            </div>
            <Switch
              id="habit-share"
              aria-describedby="habit-share-hint"
              checked={form.share_with_coowners}
              onCheckedChange={(checked) => {
                setForm((prev) => ({ ...prev, share_with_coowners: checked }))
              }}
            />
          </div>

          <div className="space-y-3 rounded-lg border p-4">
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="habit-reminders" className="text-base">
                  {t('form.reminders')}
                </Label>
                <div id="habit-reminders-hint" className="text-sm text-muted-foreground">
                  {t('form.remindersHint')}
                </div>
              </div>
              <Switch
                id="habit-reminders"
                aria-describedby="habit-reminders-hint"
                checked={form.reminder_enabled}
                onCheckedChange={(checked) => {
                  setForm((prev) => ({ ...prev, reminder_enabled: checked }))
                }}
              />
            </div>

            {form.reminder_enabled && (
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="reminder-time">{t('form.reminderTime')}</Label>
                  <Input
                    id="reminder-time"
                    type="time"
                    value={form.reminder_time}
                    onChange={(event) => {
                      setForm((prev) => ({ ...prev, reminder_time: event.target.value }))
                    }}
                  />
                </div>

                <div className="space-y-2">
                  <Label>{t('form.reminderDays')}</Label>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                    {weekdayLabels.map((label, index) => (
                      <label
                        key={label}
                        className="flex items-center gap-2 rounded-md border px-2 py-2 text-sm"
                      >
                        <Checkbox
                          checked={form.reminder_weekdays.includes(index)}
                          onCheckedChange={(checked) => {
                            toggleWeekday(index, checked === true)
                          }}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {showInlinePetSelection && (
            <div className="space-y-3 rounded-lg border p-4">
              <div className="text-sm text-muted-foreground">{t('form.petStepHint')}</div>
              <div className="space-y-2">
                {ownedPets.map((pet) => {
                  const petId = pet.id ?? 0
                  return (
                    <label key={petId} className="flex items-center gap-3 rounded-lg border p-3">
                      <Checkbox
                        checked={form.pet_ids.includes(petId)}
                        onCheckedChange={(checked) => {
                          togglePet(petId, checked === true)
                        }}
                      />
                      <span>{pet.name}</span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}
        </fieldset>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <div className="text-sm text-muted-foreground">{t('form.petStepHint')}</div>
          <div className="space-y-2">
            {ownedPets.map((pet) => {
              const petId = pet.id ?? 0
              return (
                <label key={petId} className="flex items-center gap-3 rounded-lg border p-3">
                  <Checkbox
                    disabled={Boolean(retryCreate)}
                    checked={form.pet_ids.includes(petId)}
                    onCheckedChange={(checked) => {
                      togglePet(petId, checked === true)
                    }}
                  />
                  <span>{pet.name}</span>
                </label>
              )
            })}
          </div>
        </div>
      )}

      {createOffline && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('common:status.connectionLost')}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {phone && actions}
    </ResponsiveDialog>
  )

  return (
    <>
      {editor}
      <AlertDialog open={open && confirmArchive} onOpenChange={setConfirmArchive}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('common:discardChanges.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('common:discardChanges.description')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common:actions.cancel')}</AlertDialogCancel>
            <AlertDialogAction disabled={busy || !isOnline} onClick={() => void archive()}>
              {t('archive')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
