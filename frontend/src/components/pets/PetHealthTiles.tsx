import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Scale,
  Stethoscope,
  Syringe,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useWeights } from '@/hooks/useWeights'
import { useVaccinations } from '@/hooks/useVaccinations'
import { useMedicalRecords } from '@/hooks/useMedicalRecords'
import { formatDate } from '@/lib/format-date'
import { cn } from '@/lib/utils'
import { getActiveVaccinations, hasUpcomingVaccinationDate } from '@/utils/vaccinationStatus'
import type { MedicalRecord } from '@/api/generated/model'

export type HealthSection = 'weight' | 'vaccinations' | 'medical-records'

interface TileProps {
  petId: number
  onSelect: (section: HealthSection) => void
}

export function PetHealthTiles({
  petId,
  onSelect,
  weight,
  vaccinations,
  medical,
  deceased,
}: TileProps & {
  weight: boolean
  vaccinations: boolean
  medical: boolean
  deceased: boolean
}) {
  return (
    <div className="grid gap-2 empty:hidden min-[480px]:flex sm:gap-3 md:col-span-2 md:row-start-3 md:mt-2">
      {weight && <WeightTile petId={petId} onSelect={onSelect} showEmpty={!deceased} />}
      {vaccinations && !deceased && <VaccinationTile petId={petId} onSelect={onSelect} />}
      {medical && <VetVisitTile petId={petId} onSelect={onSelect} showEmpty={!deceased} />}
    </div>
  )
}

function HealthTile({
  icon: Icon,
  title,
  value,
  detail,
  alert,
  trend,
  onClick,
}: {
  icon: LucideIcon
  title: string
  value: string
  detail?: string | null
  alert?: string | null
  trend?: { icon: LucideIcon; label: string }
  onClick: () => void
}) {
  const TrendIcon = trend?.icon
  return (
    <button
      type="button"
      onClick={onClick}
      className="grid min-h-11 min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-xl border bg-card px-3 py-2.5 text-left text-card-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring min-[480px]:flex min-[480px]:flex-1 min-[480px]:flex-col min-[480px]:items-start min-[480px]:gap-2 sm:px-4 md:max-w-[calc((100%_-_1.5rem)/3)]"
    >
      <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-1.5 text-xs leading-snug font-medium text-muted-foreground [overflow-wrap:anywhere] sm:text-sm">
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {title}
      </span>
      <span
        className={cn(
          'col-start-2 row-start-1 flex items-center gap-1 text-right text-sm leading-snug font-semibold tabular-nums [overflow-wrap:anywhere] min-[480px]:text-left sm:text-base',
          detail && 'row-span-2',
          detail && alert && 'row-span-3'
        )}
      >
        {value}
        {TrendIcon && (
          <>
            <TrendIcon className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">{trend.label}</span>
          </>
        )}
      </span>
      {detail && (
        <span className="col-start-1 row-start-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {detail}
        </span>
      )}
      {alert && (
        <span className="col-start-1 text-xs font-medium text-destructive [overflow-wrap:anywhere]">
          {alert}
        </span>
      )}
    </button>
  )
}

function WeightTile({ petId, onSelect, showEmpty }: TileProps & { showEmpty: boolean }) {
  const { t, i18n } = useTranslation('pets')
  const { items, loading, error } = useWeights(petId)
  if (loading || error) return null

  const [latest, previous] = items
    .map((record) => ({
      date: record.record_date ?? record.created_at ?? '',
      weight:
        typeof record.weight_kg === 'string'
          ? Number.parseFloat(record.weight_kg)
          : (record.weight_kg ?? NaN),
    }))
    .filter((record) => record.date && Number.isFinite(record.weight))
    .sort((a, b) => b.date.localeCompare(a.date))
  if (!latest && !showEmpty) return null

  const trend =
    latest && previous
      ? latest.weight > previous.weight
        ? { icon: ArrowUp, label: t('profile.healthTiles.weightUp') }
        : latest.weight < previous.weight
          ? { icon: ArrowDown, label: t('profile.healthTiles.weightDown') }
          : { icon: ArrowRight, label: t('profile.healthTiles.weightSteady') }
      : undefined
  const value = latest
    ? new Intl.NumberFormat(i18n.language, {
        style: 'unit',
        unit: 'kilogram',
        maximumFractionDigits: 3,
      }).format(latest.weight)
    : t('profile.healthTiles.noWeight')

  return (
    <HealthTile
      icon={Scale}
      title={t('profile.healthTiles.weight')}
      value={value}
      trend={trend}
      onClick={() => {
        onSelect('weight')
      }}
    />
  )
}

function VaccinationTile({ petId, onSelect }: TileProps) {
  const { t, i18n } = useTranslation(['pets', 'common'])
  const navigate = useNavigate()
  const { items, loading, error, getDueDateChangeStatus } = useVaccinations(petId, 'all', {
    allPages: true,
  })
  if (loading || error) return null

  const active = getActiveVaccinations(items).map((record) => ({
    record,
    changeStatus: getDueDateChangeStatus(record),
  }))
  // The overdue flag only applies to the due date the server evaluated.
  const [next] = active
    .filter(({ record, changeStatus }) => !changeStatus && hasUpcomingVaccinationDate(record))
    .map(({ record }) => record)
    .sort((a, b) => (a.due_at ?? '').localeCompare(b.due_at ?? ''))
  const overdue = active
    .filter(({ record, changeStatus }) => !changeStatus && record.due_at && record.is_overdue)
    .map(({ record }) => record.vaccine_name)
  const hasSyncIssues =
    !next &&
    active.some(({ changeStatus }) => changeStatus === 'failed' || changeStatus === 'conflicted')
  const value = next?.due_at
    ? formatDate(next.due_at.slice(0, 10), i18n.language, 'short')
    : hasSyncIssues
      ? t('common:status.syncIssues.title')
      : active.some(({ changeStatus }) => changeStatus)
        ? t('common:status.pending')
        : t('profile.healthTiles.noneScheduled')

  return (
    <HealthTile
      icon={Syringe}
      title={t('profile.healthTiles.vaccination')}
      value={value}
      detail={next?.vaccine_name}
      alert={
        overdue.length > 0
          ? t('profile.healthTiles.overdue', { names: overdue.join(', ') })
          : undefined
      }
      onClick={() => {
        if (hasSyncIssues) {
          void navigate('/settings/sync')
        } else {
          onSelect('vaccinations')
        }
      }}
    />
  )
}

const visitTypes = ['Vet Visit', 'vet_visit']

function latestVisit(records: MedicalRecord[]) {
  return records
    .filter((record) => record.record_date && visitTypes.includes(record.record_type ?? ''))
    .sort((a, b) => (b.record_date ?? '').localeCompare(a.record_date ?? ''))[0]
}

function VetVisitTile({ petId, onSelect, showEmpty }: TileProps & { showEmpty: boolean }) {
  const { items, links, loading, error, isDateOrTypePending } = useMedicalRecords(petId)
  if (loading || error) return null

  const visit = latestVisit(items)
  if (
    (!visit || isDateOrTypePending(visit)) &&
    links &&
    typeof links === 'object' &&
    'next' in links &&
    links.next
  ) {
    return (
      <OlderVetVisitTile petId={petId} onSelect={onSelect} showEmpty={showEmpty} visit={visit} />
    )
  }
  return <VetVisitValue visit={visit} onSelect={onSelect} showEmpty={showEmpty} />
}

function OlderVetVisitTile({
  petId,
  onSelect,
  showEmpty,
  visit,
}: TileProps & { showEmpty: boolean; visit?: MedicalRecord }) {
  // A visit on a later page can be newer than a projected visit on the first page.
  const current = useMedicalRecords(petId, 'Vet Visit')
  const legacy = useMedicalRecords(petId, 'vet_visit')
  const lookupComplete = current.hasData && legacy.hasData && !current.error && !legacy.error

  return (
    <VetVisitValue
      visit={latestVisit([...current.items, ...legacy.items, ...(visit ? [visit] : [])])}
      onSelect={onSelect}
      showEmpty={showEmpty && lookupComplete}
      isLatest={lookupComplete}
    />
  )
}

function VetVisitValue({
  visit,
  onSelect,
  showEmpty,
  isLatest = true,
}: {
  visit?: MedicalRecord
  onSelect: TileProps['onSelect']
  showEmpty: boolean
  isLatest?: boolean
}) {
  const { t, i18n } = useTranslation('pets')
  if (!visit && !showEmpty) return null

  return (
    <HealthTile
      icon={Stethoscope}
      title={
        isLatest ? t('profile.healthTiles.vetVisit') : t('profile.healthTiles.lastKnownVetVisit')
      }
      value={
        visit?.record_date
          ? formatDate(visit.record_date.slice(0, 10), i18n.language, 'short')
          : t('profile.healthTiles.noVisit')
      }
      detail={visit?.vet_name}
      onClick={() => {
        onSelect('medical-records')
      }}
    />
  )
}
