import type { Habit, HabitDaySummary } from '@/api/generated/model'
import { isProjectableOperation } from '@/offline/projections/operation-status'
import type { HabitDayEntriesPayload } from '@/offline/operations'
import type { OfflineOperation } from '@/offline/operations/types'
import { isHabitDayEntriesPayload } from '@/offline/operations/habit-predicates'

export interface ProjectedHabitUpdate {
  habitId: number
  data: Record<string, unknown>
}

function summarizeDayEntries(
  entries: HabitDayEntriesPayload['entries'],
  valueType: Habit['value_type'],
  petCount: number
): Pick<HabitDaySummary, 'entry_count' | 'display_value' | 'normalized_intensity'> {
  const currentEntries = entries.filter((entry) => entry.value_int !== null)
  const entryCount = currentEntries.length

  if (entryCount === 0) {
    return {
      entry_count: 0,
      display_value: null,
      normalized_intensity: 0,
    }
  }

  if (valueType === 'yes_no') {
    // Same as the server: the day's value is how many pets got a Yes.
    const yesCount = currentEntries.filter((entry) => entry.value_int === 1).length
    return {
      entry_count: entryCount,
      display_value: yesCount,
      normalized_intensity: Math.min(1, yesCount / Math.max(1, petCount)),
    }
  }

  const values = currentEntries
    .map((entry) => entry.value_int)
    .filter((value): value is number => typeof value === 'number')
  const average = values.reduce((sum, value) => sum + value, 0) / values.length

  return {
    entry_count: entryCount,
    display_value: average,
    normalized_intensity: Math.min(1, Math.max(0, average / 10)),
  }
}

export function projectHabitHeatmapDays(
  serverDays: HabitDaySummary[],
  pendingDayOperations: OfflineOperation[],
  habit: Pick<Habit, 'id' | 'value_type'>
): HabitDaySummary[] {
  const habitId = habit.id
  if (!habitId) {
    return serverDays
  }

  const dayByDate = new Map(serverDays.map((day) => [day.date ?? '', day]))

  for (const operation of pendingDayOperations) {
    if (
      operation.entityType !== 'habit' ||
      operation.operation !== 'update' ||
      !isProjectableOperation(operation)
    ) {
      continue
    }

    if (!isHabitDayEntriesPayload(operation.payload)) {
      continue
    }

    if (operation.payload.habitId !== habitId) {
      continue
    }

    const { date, displayEntries, entries: changes } = operation.payload
    const entries = displayEntries ?? changes
    const existing = dayByDate.get(date)
    const summary = summarizeDayEntries(
      entries,
      habit.value_type,
      existing?.visible_pet_count ?? entries.length
    )

    dayByDate.set(date, {
      ...(existing ?? { date }),
      date,
      ...summary,
    })
  }

  return Array.from(dayByDate.values())
}

export function projectHabit(
  serverHabit: Habit,
  pendingUpdate: ProjectedHabitUpdate | null
): Habit {
  if (!pendingUpdate) {
    return serverHabit
  }

  const { pet_ids, ...settings } = pendingUpdate.data
  const projected = { ...serverHabit, ...settings }
  if (Array.isArray(pet_ids)) {
    projected.pets = pet_ids
      .filter((id): id is number => typeof id === 'number')
      .map((id) => serverHabit.pets?.find((pet) => pet.id === id) ?? { id })
    projected.pet_count = projected.pets.length
  }
  return projected
}
