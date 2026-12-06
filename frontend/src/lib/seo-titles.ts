import type { TFunction } from 'i18next'

/**
 * Page titles for the public listing pages. They mirror the ones the server
 * puts in the shell's <title> (ShellMetaService), because this one replaces it
 * once React runs, and that is the title a rendering crawler ends up reading.
 */

interface ListingTitleInput {
  name: string
  /** 'permanent', 'pet_sitting', or one of the foster types. */
  requestType: string
  /** The species as the API names it, e.g. "Cat" or "Mèo". */
  species?: string | null
  city?: string | null
}

export function placementListingTitle(
  t: TFunction,
  locale: string,
  { name, requestType, species, city }: ListingTitleInput
): string {
  const kind =
    requestType === 'permanent'
      ? 'Permanent'
      : requestType === 'pet_sitting'
        ? 'PetSitting'
        : 'Foster'

  const trimmedCity = city?.trim()
  const trimmedSpecies = species?.trim()

  if (trimmedCity && trimmedSpecies) {
    return t(`seo.placement${kind}InCity`, {
      name,
      city: trimmedCity,
      species: trimmedSpecies.toLocaleLowerCase(locale),
    })
  }

  return t(`seo.placement${kind}`, { name })
}

type CityTitleKey = 'seo.cityPlacements' | 'seo.cityPlacementsCat' | 'seo.cityPlacementsDog'

const CITY_TITLE_BY_TYPE: Partial<Record<string, CityTitleKey>> = {
  cat: 'seo.cityPlacementsCat',
  dog: 'seo.cityPlacementsDog',
}

/**
 * "Cats looking for a home in Nha Trang" when every pet on the page is a cat,
 * otherwise the species-neutral title.
 */
export function cityListingsTitle(t: TFunction, city: string, petTypeSlugs: string[]): string {
  const distinct = Array.from(new Set(petTypeSlugs))
  const onlyType = distinct.length === 1 ? distinct[0] : undefined
  const key: CityTitleKey =
    (onlyType === undefined ? undefined : CITY_TITLE_BY_TYPE[onlyType]) ?? 'seo.cityPlacements'

  return t(key, { city })
}
