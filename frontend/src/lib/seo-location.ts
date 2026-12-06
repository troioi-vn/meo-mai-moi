import { cityName, type CityLike } from './city-name'

export function seoLocation(city: CityLike, country: string | null | undefined): string {
  return [cityName(city)?.trim(), country?.trim()].filter(Boolean).join(', ')
}
