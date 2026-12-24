import { useState } from 'react'
import { ChevronDown, Syringe } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useVaccinations } from '@/hooks/useVaccinations'
import { formatDate } from '@/lib/format-date'
import { cn } from '@/lib/utils'
import type { PetHealthSummary } from '@/types/pet'
import { calculateVaccinationStatus, getUpcomingVaccinations } from '@/utils/vaccinationStatus'

interface Props {
  petId: number
  status: PetHealthSummary['vaccination_status']
  canExpand: boolean
}

export function PetCardVaccinations({ petId, status, canExpand }: Props) {
  const { t } = useTranslation('pets')
  const [open, setOpen] = useState(false)
  if (status !== 'due_soon' && status !== 'overdue') return null

  const label = (
    <>
      <Syringe className="size-4 shrink-0" aria-hidden="true" />
      {canExpand && open ? t('vaccinations.title') : t(`profile.status.${status}`)}
    </>
  )
  const row = cn(
    'flex w-full items-center gap-2 py-3 text-left font-medium',
    status === 'overdue' ? 'text-red-700 dark:text-red-300' : 'text-amber-800 dark:text-amber-300'
  )

  return (
    <div className="mx-4 border-t">
      {canExpand ? (
        <button
          type="button"
          className={row}
          aria-expanded={open}
          onClick={() => {
            setOpen(!open)
          }}
        >
          {label}
          <ChevronDown
            className={cn('ml-auto size-4 shrink-0 text-muted-foreground', open && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      ) : (
        <div className={row}>{label}</div>
      )}
      {canExpand && open && <VaccinationDates petId={petId} />}
    </div>
  )
}

// Keep the list on the preloaded summary. Fetch private records only on expansion.
function VaccinationDates({ petId }: { petId: number }) {
  const { t, i18n } = useTranslation(['pets', 'common'])
  const { items, loading, error } = useVaccinations(petId, 'active', { allPages: true })
  if (loading || error) {
    return (
      <p role="status" className="pb-3">
        {loading ? t('common:messages.loading') : t('vaccinations.incomplete')}
      </p>
    )
  }

  // An overdue dose and an upcoming one can both appear on the same card.
  const dates = getUpcomingVaccinations(items).flatMap((record) => {
    const status = calculateVaccinationStatus([record])
    if (status !== 'overdue' && status !== 'due_soon') return []
    const date = record.due_at?.slice(0, 10)
    const formatted = formatDate(date, i18n.language, 'short')
    return (
      <li key={record.id} className="flex flex-wrap justify-between gap-x-3">
        <span className="min-w-0 wrap-anywhere">{record.vaccine_name}</span>
        <time dateTime={date} className="text-muted-foreground">
          {status === 'overdue' ? t('vaccinations.overdue', { date: formatted }) : formatted}
        </time>
      </li>
    )
  })

  if (!dates.length)
    return <p className="pb-3">{t(`profile.status.${calculateVaccinationStatus(items)}`)}</p>
  return <ul className="space-y-2 pb-4 text-[13px]">{dates}</ul>
}
