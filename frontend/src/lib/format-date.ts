import { format, parseISO } from 'date-fns'
import { enUS, es, ru, uk, vi } from 'date-fns/locale'

export function getLocalToday(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function getDateLocale(language: string) {
  switch (language.split('-')[0]) {
    case 'es':
      return es
    case 'ru':
      return ru
    case 'uk':
      return uk
    case 'vi':
      return vi
    default:
      return enUS
  }
}

/** Date and time in the app's language, for moments such as "last used". */
export function formatDateTime(value: string | null, locale: string, fallback: string): string {
  const date = value ? new Date(value) : null
  if (!date || Number.isNaN(date.getTime())) return fallback
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

/** Date-only values stay on their calendar day, including west of UTC. */
export function formatDate(
  value: string | Date | null | undefined,
  locale: string,
  month: 'short' | 'long' = 'long'
): string {
  if (!value) return '—'
  const date = typeof value === 'string' ? parseISO(value) : value
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month,
    day: 'numeric',
  }).format(date)
}
