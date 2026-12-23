import {
  differenceInCalendarDays,
  differenceInMonths,
  differenceInYears,
  isValid,
  parseISO,
} from 'date-fns'
import type { TFunction } from 'i18next'
import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNetworkStatus } from '@/hooks/use-network-status'
import type { Pet } from '@/types/pet'

function guideAge(pet: Pet, t: TFunction) {
  if (pet.birthday_precision !== 'day') return null
  const { birthday, birthday_year: year, birthday_month: month, birthday_day: day } = pet
  const date =
    birthday?.slice(0, 10) ??
    (year && month && day
      ? `${String(year)}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      : '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const birth = parseISO(date)
  const today = new Date()
  if (!isValid(birth) || birth > today) return null
  const days = differenceInCalendarDays(today, birth)
  if (days < 7) return t('age.day', { count: days })
  const months = differenceInMonths(today, birth)
  if (months < 6) return t('age.week', { count: Math.floor(days / 7) })
  const years = differenceInYears(today, birth)
  return years < 1 ? t('age.month', { count: months }) : t('age.year', { count: years })
}

export function VaccinationGuide({ pet }: { pet: Pet }) {
  const { t } = useTranslation('pets')
  const online = useNetworkStatus()
  const species = pet.pet_type?.slug.toLowerCase()
  if (pet.status === 'deceased' || (species !== 'cat' && species !== 'dog')) return null
  const age = guideAge(pet, t)

  return (
    <details key={pet.id} className="group/guide border-t text-sm leading-relaxed">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-sm pt-2 font-medium hover:underline focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        {t('vaccinations.guide.question')}
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground group-open/guide:rotate-180"
        />
      </summary>
      <div className="max-w-[85ch] space-y-4 pt-1">
        {age && (
          <p className="text-muted-foreground">
            {t('vaccinations.guide.age', { name: pet.name, age })}
          </p>
        )}
        <section className="space-y-1">
          <h4 className="font-medium text-muted-foreground italic">
            {t(`vaccinations.guide.${species}.core`)}
          </h4>
          <h5 className="font-semibold">{t(`vaccinations.guide.${species}.combination`)}</h5>
          <p>{t(`vaccinations.guide.${species}.protection`)}</p>
          <p>{t(`vaccinations.guide.${species}.young`)}</p>
          <p>{t(`vaccinations.guide.${species}.adult`)}</p>
          {species === 'dog' && <p>{t('vaccinations.guide.dog.certificate')}</p>}
        </section>
        <section className="space-y-2">
          <h4 className="font-medium text-muted-foreground italic">
            {t(`vaccinations.guide.${species}.risk`)}
          </h4>
          <div>
            <h5 className="font-semibold">{t('vaccinations.guide.rabies')}</h5>
            <p>{t('vaccinations.guide.rabiesAdvice')}</p>
          </div>
          {species === 'cat' ? (
            <div>
              <h5 className="font-semibold">{t('vaccinations.guide.cat.felv')}</h5>
              <p>{t('vaccinations.guide.cat.felvAdvice')}</p>
            </div>
          ) : (
            <>
              <div>
                <h5 className="font-semibold">{t('vaccinations.guide.dog.lepto')}</h5>
                <p>{t('vaccinations.guide.dog.leptoAdvice')}</p>
              </div>
              <div>
                <h5 className="font-semibold">{t('vaccinations.guide.dog.other')}</h5>
                <p>{t('vaccinations.guide.dog.otherAdvice')}</p>
              </div>
            </>
          )}
        </section>
        <div className="space-y-2 border-t pt-3">
          <p>
            <strong>{t('vaccinations.guide.unknown')}</strong>{' '}
            {t(`vaccinations.guide.${species}.initial`)}
          </p>
          <p>
            <strong>{t(`vaccinations.guide.${species}.group`)}</strong>{' '}
            {t('vaccinations.guide.groupAdvice')}
          </p>
        </div>
        <p className="text-muted-foreground">
          {t('vaccinations.guide.vet')}{' '}
          {online ? (
            <a
              className="underline underline-offset-2"
              href="https://wsava.org/global-guidelines/vaccination-guidelines/"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('vaccinations.guide.source')}
            </a>
          ) : (
            <>
              <span>{t('vaccinations.guide.source')}</span>{' '}
              <span className="block">{t('vaccinations.guide.sourceOffline')}</span>
            </>
          )}
        </p>
      </div>
    </details>
  )
}
