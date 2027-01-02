export const calculateAge = (birthday: string): number => {
  const birthDate = new Date(birthday)
  const today = new Date()
  let age = today.getFullYear() - birthDate.getFullYear()
  const m = today.getMonth() - birthDate.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--
  }
  return age
}

/** A short relative time such as "5m ago" or "Yesterday", then a plain date after a week. */
export const formatRelativeTime = (dateString: string, locale: string): string => {
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return ''

  const diffMins = Math.floor((Date.now() - date.getTime()) / (1000 * 60))
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffDays >= 7) {
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
    }).format(date)
  }

  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' })
  const text =
    diffMins < 1
      ? relative.format(0, 'second')
      : diffMins < 60
        ? relative.format(-diffMins, 'minute')
        : diffHours < 24
          ? relative.format(-diffHours, 'hour')
          : relative.format(-diffDays, 'day')

  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1)
}
