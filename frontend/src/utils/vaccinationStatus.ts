import type { VaccinationRecord } from '@/api/generated/model'

export type VaccinationStatusType = 'up_to_date' | 'overdue' | 'due_soon' | 'unknown'
// Type alias for compatibility with VaccinationStatusBadge component
export type VaccinationStatus = VaccinationStatusType

export function isVaccinationAlert(
  status: VaccinationStatusType | null | undefined
): status is 'overdue' | 'due_soon' {
  return status === 'overdue' || status === 'due_soon'
}

/**
 * Check if a vaccination record is active (not completed).
 */
export function isActiveVaccination(v: VaccinationRecord): boolean {
  return v.completed_at === null || v.completed_at === undefined
}

/**
 * Filter to only active (non-completed) vaccination records.
 */
export function getActiveVaccinations<T extends VaccinationRecord>(vaccinations: T[]): T[] {
  return vaccinations.filter(isActiveVaccination)
}

/**
 * Summarize active vaccinations using the same UTC calendar day as the server.
 * Projected records carry any due-date edits still waiting to sync.
 */
export function calculateVaccinationStatus(
  vaccinations: VaccinationRecord[]
): VaccinationStatusType {
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  const thirtyDaysFromToday = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000)

  let hasDueDate = false
  let hasDueSoon = false

  for (const record of getActiveVaccinations(vaccinations)) {
    if (!record.due_at) continue

    const dueDate = new Date(record.due_at.slice(0, 10))
    if (Number.isNaN(dueDate.getTime())) continue
    if (dueDate < today) return 'overdue'

    hasDueDate = true
    if (dueDate <= thirtyDaysFromToday) hasDueSoon = true
  }

  if (hasDueSoon) return 'due_soon'

  return hasDueDate ? 'up_to_date' : 'unknown'
}

/** Older cached records may not have the server's overdue flag. */
export function hasUpcomingVaccinationDate(
  record: Pick<VaccinationRecord, 'due_at'> & Partial<Pick<VaccinationRecord, 'is_overdue'>>
): boolean {
  return Boolean(record.due_at) && record.is_overdue === false
}

// Keep all open dates visible, including those long overdue.
export function getUpcomingVaccinations<T extends VaccinationRecord>(vaccinations: T[]): T[] {
  return vaccinations
    .filter((v) => isActiveVaccination(v) && v.due_at)
    .sort((a, b) => (a.due_at ?? '').localeCompare(b.due_at ?? ''))
}

/**
 * Calculate the interval in days between administered_at and due_at.
 * Returns null if either date is missing.
 */
export function getVaccinationIntervalDays(v: VaccinationRecord): number | null {
  if (!v.administered_at || !v.due_at) return null
  const administered = new Date(v.administered_at ?? 0)
  const due = new Date(v.due_at ?? 0)
  const diffMs = due.getTime() - administered.getTime()
  return Math.round(diffMs / (1000 * 60 * 60 * 24))
}

/**
 * Calculate the next due date based on a new administered date and the original interval.
 */
export function calculateNextDueDate(newAdministeredAt: string, intervalDays: number): string {
  const administered = new Date(newAdministeredAt)
  const nextDue = new Date(administered.getTime() + intervalDays * 24 * 60 * 60 * 1000)
  return nextDue.toISOString().split('T')[0] ?? ''
}
