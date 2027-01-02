import { useEffect, useState } from 'react'
import type { Habit, HabitDayEntry } from '@/api/generated/model'
import { getHabitDayEntries, putHabitDayEntries } from '@/api/habits-day'
import { Button } from '@/components/ui/button'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { LoadingState } from '@/components/ui/LoadingState'
import { useDirtyFormState } from '@/hooks/use-app-update'
import { useDraftHistoryGuard } from '@/hooks/use-draft-history-guard'
import { cn } from '@/lib/utils'
import { PetAvatar } from './PetAvatar'
import { toast } from '@/lib/i18n-toast'
import { format, parseISO, subDays } from 'date-fns'
import { CopyCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNetworkStatus } from '@/hooks/use-network-status'
import { useInputsChanged } from '@/hooks/use-inputs-changed'
import {
  enqueueOperation,
  isHabitDayEntriesPayload,
  type HabitDayEntriesPayload,
  isPendingHabitDayEntriesOperationForDate,
  listOperations,
  updateOperation,
} from '@/offline/operations'
import { generateQueueId } from '@/offline/queue-core'

const MAX_SCALE_BUTTONS = 10
const NO_PREVIOUS_VALUES = new Map<number, number>()
const NO_ENTRIES: HabitDayEntry[] = []

interface HabitDayDraft {
  key: string
  baseline: HabitDayEntry[]
  entries: HabitDayEntry[]
  latest?: HabitDayEntry[]
}

function scoreSnapshot(entries: HabitDayEntry[]) {
  const scores = entries.flatMap((entry) =>
    entry.is_current_pet && entry.pet_id != null
      ? [[entry.pet_id, entry.value_int ?? null] as const]
      : []
  )
  scores.sort(([left], [right]) => left - right)
  return JSON.stringify(scores)
}

function hasEdits(draft: HabitDayDraft) {
  return scoreSnapshot(draft.entries) !== scoreSnapshot(draft.baseline)
}

function refreshDraft(draft: HabitDayDraft, refreshed: HabitDayEntry[]): HabitDayDraft {
  if (!hasEdits(draft)) return { key: draft.key, baseline: refreshed, entries: refreshed }
  if (scoreSnapshot(refreshed) !== scoreSnapshot(draft.baseline))
    return { ...draft, latest: refreshed }
  return { key: draft.key, baseline: refreshed, entries: draft.entries }
}

interface HabitDayDialogProps {
  habit: Habit
  date: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}

export function HabitDayDialog(props: HabitDayDialogProps) {
  const { habit, date, open, onOpenChange, onSaved } = props
  const { t, i18n } = useTranslation(['habits', 'common'])
  const isOnline = useNetworkStatus()
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<HabitDayDraft>()
  const [loadFailed, setLoadFailed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [reload, setReload] = useState(0)
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false)
  const [previousDay, setPreviousDay] = useState<{ key: string; values: Map<number, number> }>()
  const dayKey = `${String(habit.id)}:${date}`
  const currentDraft = draft?.key === dayKey ? draft : undefined
  const entries = currentDraft?.entries ?? NO_ENTRIES
  const loading = Boolean(habit.id) && !currentDraft && !loadFailed
  const previousValues =
    isOnline && previousDay?.key === dayKey ? previousDay.values : NO_PREVIOUS_VALUES

  const dayInputsChanged = useInputsChanged([dayKey, open])
  if (dayInputsChanged) {
    setDraft(undefined)
    setLoadFailed(false)
  }
  const entryInputsChanged = useInputsChanged([dayKey, habit, isOnline, open])
  if (entryInputsChanged) setRefreshing(Boolean(open && isOnline && habit.id))

  useEffect(() => {
    if (!open || !habit.id) return

    let cancelled = false
    const request = isOnline
      ? getHabitDayEntries(habit.id, date).then((data) => data.entries)
      : entriesFromHabitPetsWithPending(habit, date)
    void request
      .then((refreshed) => {
        if (cancelled) return
        setRefreshing(false)
        setLoadFailed(false)
        setDraft((current) => {
          if (current?.key !== dayKey) {
            return { key: dayKey, baseline: refreshed, entries: refreshed }
          }
          // Offline defaults cannot replace scores we already loaded for this day.
          if (!isOnline) return current

          return refreshDraft(current, refreshed)
        })
      })
      .catch(() => {
        if (cancelled) return
        setRefreshing(false)
        setLoadFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [date, dayKey, habit, isOnline, open, reload])

  // Yesterday's values sit next to each pet as a reference and power "Same as
  // yesterday". Online only: offline there is nothing reliable to show.
  useEffect(() => {
    if (!open || !habit.id || !isOnline) return

    let cancelled = false
    const previousDate = format(subDays(parseISO(date), 1), 'yyyy-MM-dd')
    const habitId = habit.id
    void Promise.resolve()
      .then(() => getHabitDayEntries(habitId, previousDate))
      .then((data) => {
        if (cancelled) return
        const values = new Map<number, number>()
        for (const entry of data.entries) {
          if (entry.pet_id != null && entry.value_int != null) {
            values.set(entry.pet_id, entry.value_int)
          }
        }
        setPreviousDay({ key: dayKey, values })
      })
      .catch(() => {
        // No reference values; the dialog works without them.
      })

    return () => {
      cancelled = true
    }
  }, [date, dayKey, habit.id, isOnline, open])

  if (!open && confirmCloseOpen) {
    setConfirmCloseOpen(false)
  }

  const hasUnsavedChanges = currentDraft != null && hasEdits(currentDraft)

  useDirtyFormState(open && hasUnsavedChanges)
  const historyGuard = useDraftHistoryGuard({
    open,
    dirty: hasUnsavedChanges,
    busy: saving,
    onBackRequested: () => {
      setConfirmCloseOpen(true)
    },
  })

  const updateEntries = (update: (current: HabitDayEntry[]) => HabitDayEntry[]) => {
    setDraft((current) => {
      if (current?.key !== dayKey) return current
      const updated = { ...current, entries: update(current.entries) }
      return current.latest ? refreshDraft(updated, current.latest) : updated
    })
  }

  const updateEntry = (petId: number, value: number | null) => {
    updateEntries((prev) =>
      prev.map((entry) => (entry.pet_id === petId ? { ...entry, value_int: value } : entry))
    )
  }

  const finishClose = () => {
    if (!historyGuard.continueBack()) onOpenChange(false)
  }

  const handleSave = async () => {
    if (!habit.id || !canSave) return
    setSaving(true)
    try {
      const payloadEntries = entries
        .filter((entry) => entry.is_current_pet)
        .map((entry) => ({
          pet_id: entry.pet_id ?? 0,
          value_int:
            habit.value_type === 'yes_no'
              ? entry.value_int === 1
                ? 1
                : null
              : (entry.value_int ?? null),
        }))

      // The endpoint upserts individual pets. Untouched rows may have newer scores.
      const baseline = new Map(
        currentDraft?.baseline.map((entry) => [entry.pet_id, entry.value_int ?? null])
      )
      const changes = payloadEntries.filter(
        (entry) => entry.value_int !== baseline.get(entry.pet_id)
      )
      if (!changes.length) {
        finishClose()
        return
      }
      if (isOnline) {
        await putHabitDayEntries(habit.id, date, { entries: changes })
      } else {
        await enqueueOrReplaceHabitDayOperation({
          habitId: habit.id,
          date,
          entries: changes,
          displayEntries: payloadEntries,
        })
      }

      setDraft((current) =>
        current?.key === dayKey ? { ...current, baseline: current.entries } : current
      )
      setConfirmCloseOpen(false)
      toast.success('habits:messages.saved')
      onSaved()
      finishClose()
    } catch {
      toast.error('common:errors.generic')
    } finally {
      setSaving(false)
    }
  }

  const handleAttemptClose = () => {
    if (saving) {
      return
    }

    if (hasUnsavedChanges) {
      setConfirmCloseOpen(true)
      return
    }

    onOpenChange(false)
  }

  const formattedTitleDate = new Intl.DateTimeFormat(i18n.language, {
    weekday: 'short',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(parseISO(date))
  const isYesNo = habit.value_type === 'yes_no'
  const currentEntries = entries.filter((entry) => entry.is_current_pet)
  const hasCurrentEntries = currentEntries.length > 0
  const canSave =
    hasCurrentEntries &&
    !saving &&
    !refreshing &&
    !(isOnline && loadFailed) &&
    !currentDraft?.latest
  const allYes = hasCurrentEntries && currentEntries.every((entry) => entry.value_int === 1)
  const scaleOptions = Array.from(
    {
      length: Math.max(0, (habit.scale_max ?? 10) - (habit.scale_min ?? 1) + 1),
    },
    (_, index) => (habit.scale_min ?? 1) + index
  )
  // Up to ten values fit as tap targets; a wider custom scale falls back to a select.
  const useScaleButtons = scaleOptions.length > 0 && scaleOptions.length <= MAX_SCALE_BUTTONS
  const scaleColumns = Math.min(scaleOptions.length, 5)
  // A value the scale no longer allows (it was narrowed since yesterday) is not
  // offered: the server would reject the whole save.
  const previousValueFor = (entry: HabitDayEntry) => {
    const previous = previousValues.get(entry.pet_id ?? 0)
    if (previous === undefined) return undefined
    if (isYesNo) return previous
    return previous >= (habit.scale_min ?? 1) && previous <= (habit.scale_max ?? 10)
      ? previous
      : undefined
  }
  const canCopyYesterday = currentEntries.some(
    (entry) => entry.value_int == null && previousValueFor(entry) !== undefined
  )

  const setAllYes = (checked: boolean) => {
    updateEntries((prev) =>
      prev.map((entry) =>
        entry.is_current_pet ? { ...entry, value_int: checked ? 1 : null } : entry
      )
    )
  }

  const copyYesterday = () => {
    updateEntries((prev) =>
      prev.map((entry) => {
        const previous = previousValueFor(entry)
        return entry.is_current_pet && entry.value_int == null && previous !== undefined
          ? { ...entry, value_int: previous }
          : entry
      })
    )
  }

  const yesterdayHint = (entry: HabitDayEntry) => {
    const previous = previousValueFor(entry)
    if (previous === undefined) return null
    if (isYesNo) return previous === 1 ? t('dayDialog.yesterdayDone') : null
    return t('dayDialog.yesterday', { value: previous })
  }

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={handleAttemptClose}
        title={t('dayDialog.title', { date: formattedTitleDate })}
        className="sm:max-w-xl"
        busy={saving}
        footer={
          <div className="flex justify-end">
            <Button
              type="button"
              className="w-full sm:w-auto"
              onClick={() => {
                void handleSave()
              }}
              disabled={!canSave}
            >
              {saving ? t('dayDialog.saving') : t('dayDialog.save')}
            </Button>
          </div>
        }
      >
        {loadFailed && (
          <div className="mb-4 space-y-2">
            <p role="alert" className="text-destructive">
              {t('common:errors.generic')}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLoadFailed(false)
                setRefreshing(isOnline)
                setReload((current) => current + 1)
              }}
            >
              {t('common:actions.tryAgain')}
            </Button>
          </div>
        )}
        {currentDraft?.latest && (
          <div className="mb-4 space-y-2">
            <p role="alert" className="text-destructive">
              {t('dayDialog.reconnectConflict')}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setDraft((current) =>
                  current?.latest
                    ? { key: current.key, baseline: current.latest, entries: current.latest }
                    : current
                )
              }}
            >
              {t('dayDialog.reloadScores')}
            </Button>
          </div>
        )}
        {loading ? (
          <LoadingState message={t('loadingDay')} />
        ) : currentDraft ? (
          <div className="px-0.5">
            {(isYesNo && currentEntries.length > 1) || isOnline ? (
              <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border/50 pb-3">
                {/* Keep the score rows still while yesterday's request is pending. */}
                {isOnline ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!canCopyYesterday}
                    onClick={copyYesterday}
                  >
                    <CopyCheck className="mr-1.5 h-4 w-4" />
                    {t('dayDialog.copyYesterday')}
                  </Button>
                ) : (
                  <span />
                )}
                {isYesNo && currentEntries.length > 1 ? (
                  <label className="flex items-center gap-3 text-sm font-medium">
                    {t('dayDialog.allPets')}
                    <Switch checked={allYes} onCheckedChange={setAllYes} />
                  </label>
                ) : null}
              </div>
            ) : null}

            <ul>
              {entries.map((entry) => {
                const hint = yesterdayHint(entry)
                const petId = entry.pet_id ?? 0

                return (
                  <li
                    key={entry.pet_id}
                    className={cn(
                      'flex gap-3 border-b border-border/50 py-3 last:border-0',
                      isYesNo ? 'items-center' : 'items-start'
                    )}
                  >
                    <PetAvatar name={entry.pet_name} photoUrl={entry.pet_photo_url} />
                    <div className="min-w-0 flex-1">
                      <div
                        className={cn(
                          'flex min-w-0 items-baseline gap-2',
                          !isYesNo && 'min-h-10 items-center'
                        )}
                      >
                        <span className="truncate text-base font-medium">{entry.pet_name}</span>
                        {hint ? (
                          <span className="shrink-0 text-xs text-muted-foreground">{hint}</span>
                        ) : null}
                      </div>
                      {!entry.is_current_pet && (
                        <span className="text-xs leading-none text-muted-foreground">
                          {t('dayDialog.historicalPet')}
                        </span>
                      )}
                      {!isYesNo && useScaleButtons ? (
                        <div
                          role="group"
                          aria-label={entry.pet_name ?? ''}
                          className="mt-1 grid gap-1.5"
                          style={{
                            gridTemplateColumns: `repeat(${String(scaleColumns)}, minmax(0, 1fr))`,
                          }}
                        >
                          {scaleOptions.map((value) => {
                            const selected = entry.value_int === value
                            const wasYesterday = previousValues.get(petId) === value

                            return (
                              <button
                                key={value}
                                type="button"
                                disabled={!entry.is_current_pet}
                                aria-pressed={selected}
                                aria-label={`${entry.pet_name ?? ''}: ${String(value)}`}
                                onClick={() => {
                                  // Tapping the chosen value again clears it.
                                  updateEntry(petId, selected ? null : value)
                                }}
                                className={cn(
                                  'h-10 rounded-md border text-base font-semibold tabular-nums transition-colors disabled:opacity-50',
                                  selected
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-input bg-background hover:bg-muted',
                                  !selected && wasYesterday && 'border-dashed border-primary/60'
                                )}
                              >
                                {value}
                              </button>
                            )
                          })}
                        </div>
                      ) : null}
                    </div>
                    {isYesNo ? (
                      <Switch
                        checked={entry.value_int === 1}
                        disabled={!entry.is_current_pet}
                        aria-label={`${entry.pet_name ?? ''}: ${t('dayDialog.yes')}`}
                        onCheckedChange={(checked) => {
                          updateEntry(petId, checked ? 1 : null)
                        }}
                      />
                    ) : !useScaleButtons ? (
                      <Select
                        value={entry.value_int === null ? 'unset' : String(entry.value_int)}
                        disabled={!entry.is_current_pet}
                        onValueChange={(value) => {
                          updateEntry(petId, value === 'unset' ? null : Number(value))
                        }}
                      >
                        <SelectTrigger
                          className="w-auto shrink-0"
                          aria-label={entry.pet_name ?? ''}
                        >
                          <SelectValue
                            placeholder={`${String(habit.scale_min ?? 1)}-${String(habit.scale_max ?? 10)}`}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unset">{t('dayDialog.unset')}</SelectItem>
                          {scaleOptions.map((value) => (
                            <SelectItem key={value} value={String(value)}>
                              {String(value)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}
      </ResponsiveDialog>

      <AlertDialog
        open={confirmCloseOpen}
        onOpenChange={(open) => {
          if (!open && !saving) {
            historyGuard.cancelBack()
            setConfirmCloseOpen(false)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('dayDialog.unsavedChangesTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('dayDialog.unsavedChangesDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>{t('common:actions.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={saving}
              onClick={() => {
                setConfirmCloseOpen(false)
                finishClose()
              }}
            >
              {t('dayDialog.closeWithoutSaving')}
            </AlertDialogAction>
            <Button
              disabled={!canSave}
              onClick={() => {
                void handleSave()
              }}
            >
              {t('dayDialog.saveBeforeClosing')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function entriesFromHabitPets(habit: Habit): HabitDayEntry[] {
  return (habit.pets ?? [])
    .filter((pet) => pet.id != null)
    .map((pet) => ({
      pet_id: pet.id,
      pet_name: pet.name,
      pet_photo_url: pet.photo_url,
      value_int: null,
      is_current_pet: true,
      has_entry: false,
    }))
}

async function entriesFromHabitPetsWithPending(
  habit: Habit,
  date: string
): Promise<HabitDayEntry[]> {
  const habitId = habit.id
  const offlineEntries = entriesFromHabitPets(habit)
  if (!habitId) {
    return offlineEntries
  }

  const operations = await listOperations()
  const pendingOperation = operations.find((operation) =>
    isPendingHabitDayEntriesOperationForDate(operation, habitId, date)
  )
  const payload = pendingOperation?.payload

  if (!isHabitDayEntriesPayload(payload)) return offlineEntries
  const pendingEntries = payload.displayEntries ?? payload.entries
  const valueByPetId = new Map(pendingEntries.map((entry) => [entry.pet_id, entry.value_int]))

  return offlineEntries.map((entry) => ({
    ...entry,
    value_int: entry.pet_id == null ? entry.value_int : (valueByPetId.get(entry.pet_id) ?? null),
    has_entry: entry.pet_id == null ? entry.has_entry : valueByPetId.has(entry.pet_id),
  }))
}

async function enqueueOrReplaceHabitDayOperation(payload: HabitDayEntriesPayload) {
  const { habitId, date } = payload
  const operations = await listOperations()
  const existingOperation = operations.find((operation) =>
    isPendingHabitDayEntriesOperationForDate(operation, habitId, date)
  )

  if (existingOperation && isHabitDayEntriesPayload(existingOperation.payload)) {
    const merged = new Map(existingOperation.payload.entries.map((entry) => [entry.pet_id, entry]))
    for (const entry of payload.entries) merged.set(entry.pet_id, entry)
    await updateOperation(existingOperation.id, {
      status: 'pending',
      payload: { ...payload, entries: [...merged.values()] },
      lastError: undefined,
    })
    return existingOperation.id
  }

  const idempotencyKey = generateQueueId()

  return enqueueOperation({
    idempotencyKey,
    entityType: 'habit',
    entityId: habitId,
    operation: 'update',
    payload,
  })
}
