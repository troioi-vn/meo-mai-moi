import { useEffect, useMemo, useState } from 'react'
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
  isPendingHabitDayEntriesOperationForDate,
  listOperations,
  updateOperation,
} from '@/offline/operations'
import { generateQueueId } from '@/offline/queue-core'

const MAX_SCALE_BUTTONS = 10
const NO_PREVIOUS_VALUES = new Map<number, number>()

interface HabitDayDialogProps {
  habit: Habit
  date: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}

export function HabitDayDialog(props: HabitDayDialogProps) {
  const { habit, date, open, onOpenChange, onSaved } = props
  const { t } = useTranslation(['habits', 'common'])
  const isOnline = useNetworkStatus()
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [entries, setEntries] = useState<HabitDayEntry[]>([])
  const [initialEntries, setInitialEntries] = useState<HabitDayEntry[]>([])
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false)
  const [previousDay, setPreviousDay] = useState<{ key: string; values: Map<number, number> }>()
  const previousDayKey = `${String(habit.id)}:${date}`
  const previousValues =
    isOnline && previousDay?.key === previousDayKey ? previousDay.values : NO_PREVIOUS_VALUES

  // Show the spinner in the same render that asks for new entries; the effect fetches them.
  const entryInputsChanged = useInputsChanged([date, habit, isOnline, open])
  if (entryInputsChanged && open && habit.id) {
    setLoading(true)
  }

  useEffect(() => {
    if (!open || !habit.id) return

    if (!isOnline) {
      void entriesFromHabitPetsWithPending(habit, date).then((offlineEntries) => {
        setEntries(offlineEntries)
        setInitialEntries(offlineEntries)
        setLoading(false)
      })
      return
    }

    void getHabitDayEntries(habit.id, date)
      .then((data) => {
        setEntries(data.entries)
        setInitialEntries(data.entries)
      })
      .finally(() => {
        setLoading(false)
      })
  }, [date, habit, habit.id, isOnline, open])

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
        setPreviousDay({ key: previousDayKey, values })
      })
      .catch(() => {
        // No reference values; the dialog works without them.
      })

    return () => {
      cancelled = true
    }
  }, [date, habit.id, isOnline, open, previousDayKey])

  if (!open && confirmCloseOpen) {
    setConfirmCloseOpen(false)
  }

  const comparableEntries = useMemo(
    () =>
      JSON.stringify(
        entries
          .filter((entry) => entry.is_current_pet)
          .map((entry) => ({
            pet_id: entry.pet_id ?? 0,
            value_int: entry.value_int ?? null,
          }))
          .sort((left, right) => left.pet_id - right.pet_id)
      ),
    [entries]
  )

  const comparableInitialEntries = useMemo(
    () =>
      JSON.stringify(
        initialEntries
          .filter((entry) => entry.is_current_pet)
          .map((entry) => ({
            pet_id: entry.pet_id ?? 0,
            value_int: entry.value_int ?? null,
          }))
          .sort((left, right) => left.pet_id - right.pet_id)
      ),
    [initialEntries]
  )
  const hasUnsavedChanges = !loading && comparableEntries !== comparableInitialEntries

  useDirtyFormState(open && hasUnsavedChanges)

  const updateEntry = (petId: number, value: number | null) => {
    setEntries((prev) =>
      prev.map((entry) => (entry.pet_id === petId ? { ...entry, value_int: value } : entry))
    )
  }

  const handleSave = async () => {
    if (!habit.id) return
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

      if (isOnline) {
        await putHabitDayEntries(habit.id, date, {
          entries: payloadEntries,
        })
      } else {
        await enqueueOrReplaceHabitDayOperation(habit.id, date, payloadEntries)
      }

      setInitialEntries(entries)
      setConfirmCloseOpen(false)
      toast.success('habits:messages.saved')
      onSaved()
      onOpenChange(false)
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

  const handlePreventedClose = (event: { preventDefault: () => void }) => {
    if (!hasUnsavedChanges || saving) {
      return
    }

    event.preventDefault()
    setConfirmCloseOpen(true)
  }

  const formattedTitleDate = `${format(parseISO(date), 'EEE')}, ${format(parseISO(date), 'dd/MM/yyyy')}`
  const isYesNo = habit.value_type === 'yes_no'
  const currentEntries = entries.filter((entry) => entry.is_current_pet)
  const hasCurrentEntries = currentEntries.length > 0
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
    setEntries((prev) =>
      prev.map((entry) =>
        entry.is_current_pet ? { ...entry, value_int: checked ? 1 : null } : entry
      )
    )
  }

  const copyYesterday = () => {
    setEntries((prev) =>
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
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen) {
            return
          }

          handleAttemptClose()
        }}
      >
        <DialogContent
          className="sm:max-w-xl"
          aria-describedby={undefined}
          onInteractOutside={handlePreventedClose}
          onPointerDownOutside={handlePreventedClose}
          onEscapeKeyDown={handlePreventedClose}
        >
          <DialogHeader>
            <DialogTitle>{t('dayDialog.title', { date: formattedTitleDate })}</DialogTitle>
          </DialogHeader>

          {loading ? (
            <LoadingState message={t('loadingDay')} />
          ) : (
            <div className="-mr-2 max-h-[60vh] overflow-x-hidden overflow-y-auto pr-2 pl-0.5">
              {(isYesNo && currentEntries.length > 1) || canCopyYesterday ? (
                <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border/50 pb-3">
                  {canCopyYesterday ? (
                    <Button type="button" variant="outline" size="sm" onClick={copyYesterday}>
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
          )}

          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                void handleSave()
              }}
              disabled={loading || saving || !hasCurrentEntries}
            >
              {saving ? t('dayDialog.saving') : t('dayDialog.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmCloseOpen} onOpenChange={setConfirmCloseOpen}>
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
                onOpenChange(false)
              }}
            >
              {t('dayDialog.closeWithoutSaving')}
            </AlertDialogAction>
            <AlertDialogAction
              disabled={saving || !hasCurrentEntries}
              onClick={() => {
                void handleSave()
              }}
            >
              {t('dayDialog.saveBeforeClosing')}
            </AlertDialogAction>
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

  if (!payload || typeof payload !== 'object' || !('entries' in payload)) {
    return offlineEntries
  }

  const pendingEntries = (payload as { entries?: unknown }).entries
  if (!Array.isArray(pendingEntries)) {
    return offlineEntries
  }

  const valueByPetId = new Map<number, number | null>()
  for (const entry of pendingEntries) {
    if (!entry || typeof entry !== 'object') {
      continue
    }

    const candidate = entry as { pet_id?: unknown; value_int?: unknown }
    if (
      typeof candidate.pet_id === 'number' &&
      (candidate.value_int === null || typeof candidate.value_int === 'number')
    ) {
      valueByPetId.set(candidate.pet_id, candidate.value_int)
    }
  }

  return offlineEntries.map((entry) => ({
    ...entry,
    value_int: entry.pet_id == null ? entry.value_int : (valueByPetId.get(entry.pet_id) ?? null),
    has_entry: entry.pet_id == null ? entry.has_entry : valueByPetId.has(entry.pet_id),
  }))
}

async function enqueueOrReplaceHabitDayOperation(
  habitId: number,
  date: string,
  entries: { pet_id: number; value_int: number | null }[]
) {
  const operations = await listOperations()
  const existingOperation = operations.find((operation) =>
    isPendingHabitDayEntriesOperationForDate(operation, habitId, date)
  )

  const payload = {
    habitId,
    date,
    entries,
  }

  if (existingOperation) {
    await updateOperation(existingOperation.id, {
      status: 'pending',
      payload,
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
