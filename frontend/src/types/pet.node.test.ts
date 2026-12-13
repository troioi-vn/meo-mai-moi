import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import i18n from '@/i18n'
import { formatBirthDate, formatPetAge } from './pet'

describe('formatBirthDate', () => {
  it('keeps the calendar day west of UTC', () => {
    vi.stubEnv('TZ', 'America/New_York')
    try {
      expect(
        formatBirthDate(
          { birthday: '2020-01-15T00:00:00.000000Z', birthday_precision: 'day' },
          'en'
        )
      ).toBe('Jan 15, 2020')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('uses the given locale rather than the browser one', () => {
    expect(formatBirthDate({ birthday: '2020-01-15', birthday_precision: 'day' }, 'ru')).toBe(
      new Date(2020, 0, 15).toLocaleDateString('ru', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    )
  })

  it('shows only the year for year precision', () => {
    expect(formatBirthDate({ birthday_precision: 'year', birthday_year: 2020 }, 'en')).toBe('2020')
  })
})

describe('formatPetAge', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it.each([
    ['America/New_York', '2025-01-01T06:00:00Z'],
    ['UTC', '2024-12-31T17:30:00Z'],
  ])('shows a newborn as zero days old in %s', (timeZone, instant) => {
    vi.stubEnv('TZ', timeZone)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(instant))

    const t = i18n.getFixedT('en')
    const birthday = { birthday: '2025-01-01T00:00:00.000000Z', birthday_precision: 'day' } as const
    expect(formatPetAge(birthday, t)).toBe(t('pets:age.day', { count: 0 }))
  })

  it('shows zero months when a birth month has started only farther east', () => {
    vi.stubEnv('TZ', 'UTC')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2024-12-31T17:30:00Z'))

    const t = i18n.getFixedT('en')
    const birthday = {
      birthday_precision: 'month',
      birthday_year: 2025,
      birthday_month: 1,
    } as const
    expect(formatPetAge(birthday, t)).toBe(
      t('pets:age.approx', { text: t('pets:age.month', { count: 0 }) })
    )
  })
})
