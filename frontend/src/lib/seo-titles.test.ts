import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { cityListingsTitle, placementListingTitle } from './seo-titles'

describe('placementListingTitle', () => {
  it('names the species and the city when both are known', async () => {
    await i18n.changeLanguage('en')
    expect(
      placementListingTitle(i18n.t, 'en', {
        name: 'Mây',
        requestType: 'permanent',
        species: 'Cat',
        city: 'Nha Trang',
      })
    ).toBe('Mây the cat needs a home in Nha Trang')
  })

  it('words the title for each language', async () => {
    await i18n.changeLanguage('ru')
    expect(
      placementListingTitle(i18n.t, 'ru', {
        name: 'Беляш',
        requestType: 'foster_free',
        species: 'Кошка',
        city: 'Нячанг',
      })
    ).toBe('Беляш (кошка) ищет передержку — Нячанг')
    await i18n.changeLanguage('en')
  })

  it('keeps the short title without a city', async () => {
    await i18n.changeLanguage('en')
    expect(
      placementListingTitle(i18n.t, 'en', { name: 'Mây', requestType: 'permanent', species: 'Cat' })
    ).toBe('Mây needs a home')
  })
})

describe('cityListingsTitle', () => {
  it('names the species only when every pet shares it', async () => {
    await i18n.changeLanguage('en')
    expect(cityListingsTitle(i18n.t, 'Nha Trang', ['cat', 'cat'])).toBe(
      'Cats looking for a home in Nha Trang'
    )
    expect(cityListingsTitle(i18n.t, 'Nha Trang', ['cat', 'dog'])).toBe(
      'Pets looking for a home in Nha Trang'
    )
  })
})
