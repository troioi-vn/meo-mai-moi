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
import { startOfDay, parseISO } from 'date-fns'
import { useWeights } from '@/hooks/useWeights'
import { useVaccinations } from '@/hooks/useVaccinations'
import { useMedicalRecords } from '@/hooks/useMedicalRecords'
import { formatDate } from '@/lib/format-date'
import { getActiveVaccinations } from '@/utils/vaccinationStatus'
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
}: TileProps & {
  weight: boolean
  vaccinations: boolean
  medical: boolean
}) {
  return (
    <div className="flex gap-2 empty:hidden max-[359px]:flex-col sm:gap-3 md:col-span-2 md:row-start-3 md:mt-2">
      {weight && <WeightTile petId={petId} onSelect={onSelect} />}
      {vaccinations && <VaccinationTile petId={petId} onSelect={onSelect} />}
      {medical && <VetVisitTile petId={petId} onSelect={onSelect} />}
    </div>
  )
}

function HealthTile({
  icon: Icon,
  title,
  value,
  detail,
  trend,
  onClick,
}: {
  icon: LucideIcon
  title: string
  value: string
  detail?: string | null
  trend?: { icon: LucideIcon; label: string }
  onClick: () => void
}) {
  const TrendIcon = trend?.icon
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-2 rounded-xl border bg-card px-2.5 py-3 text-left text-card-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-4 md:max-w-[calc((100%_-_1.5rem)/3)]"
    >
      <span className="flex items-center gap-1.5 text-xs leading-snug font-medium text-muted-foreground [overflow-wrap:anywhere] sm:text-sm">
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {title}
      </span>
      <span className="flex items-center gap-1 text-sm leading-snug font-semibold tabular-nums [overflow-wrap:anywhere] sm:text-base">
        {value}
        {TrendIcon && (
          <>
            <TrendIcon className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">{trend.label}</span>
          </>
        )}
      </span>
      {detail && (
        <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{detail}</span>
      )}
    </button>
  )
}

function WeightTile({ petId, onSelect }: TileProps) {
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
    : t('profile.healthTiles.addWeight')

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
  const { t, i18n } = useTranslation('pets')
  const { items, loading, error } = useVaccinations(petId, 'active', { allPages: true })
  if (loading || error) return null

  // A vaccination due today is still upcoming on its local calendar day.
  // oxlint-disable-next-line react/purity
  const today = startOfDay(new Date())
  const [next] = getActiveVaccinations(items)
    .filter((record) => record.due_at && parseISO(record.due_at.slice(0, 10)) >= today)
    .sort((a, b) => (a.due_at ?? '').localeCompare(b.due_at ?? ''))
  const value = next?.due_at
    ? formatDate(next.due_at.slice(0, 10), i18n.language)
    : items.length > 0
      ? t('profile.healthTiles.noneScheduled')
      : t('profile.healthTiles.addVaccination')

  return (
    <HealthTile
      icon={Syringe}
      title={t('profile.healthTiles.vaccination')}
      value={value}
      detail={next?.vaccine_name}
      onClick={() => {
        onSelect('vaccinations')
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

function VetVisitTile({ petId, onSelect }: TileProps) {
  const { items, links, loading, error } = useMedicalRecords(petId)
  if (loading || error) return null

  const visit = latestVisit(items)
  if (!visit && links && typeof links === 'object' && 'next' in links && links.next) {
    return <OlderVetVisitTile petId={petId} onSelect={onSelect} />
  }
  return <VetVisitValue visit={visit} onSelect={onSelect} />
}

function OlderVetVisitTile({ petId, onSelect }: TileProps) {
  // The unfiltered first page can be full of other kinds of medical records.
  const current = useMedicalRecords(petId, 'Vet Visit')
  const legacy = useMedicalRecords(petId, 'vet_visit')
  if (current.loading || legacy.loading || current.error || legacy.error) return null

  return (
    <VetVisitValue visit={latestVisit([...current.items, ...legacy.items])} onSelect={onSelect} />
  )
}

function VetVisitValue({
  visit,
  onSelect,
}: {
  visit?: MedicalRecord
  onSelect: TileProps['onSelect']
}) {
  const { t, i18n } = useTranslation('pets')
  return (
    <HealthTile
      icon={Stethoscope}
      title={t('profile.healthTiles.vetVisit')}
      value={
        visit?.record_date
          ? formatDate(visit.record_date.slice(0, 10), i18n.language)
          : t('profile.healthTiles.addVisit')
      }
      detail={visit?.vet_name}
      onClick={() => {
        onSelect('medical-records')
      }}
    />
  )
}
