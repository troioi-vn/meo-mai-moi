import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { screen } from '@testing-library/react'
import i18n from '@/i18n'
import { renderWithRouter } from '@/testing'
import { CountrySelect, getCountryName } from './CountrySelect'

vi.mock('@/api/countries', () => ({ getCountries: () => Promise.resolve([]) }))

describe('CountrySelect', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en')
  })

  it.each([
    ['es', 'Alemania'],
    ['uk', 'Німеччина'],
    ['vi', 'Đức'],
    ['ru', 'Германия'],
  ])('shows country names in %s', async (locale, name) => {
    await i18n.changeLanguage(locale)
    renderWithRouter(<CountrySelect value="DE" />)

    expect(await screen.findByText(new RegExp(name))).toBeInTheDocument()
    expect(getCountryName('DE', locale)).toBe(name)
  })
})
