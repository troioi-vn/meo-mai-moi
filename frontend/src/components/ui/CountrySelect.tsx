import * as React from 'react'
import countries from 'i18n-iso-countries'
import enLocale from 'i18n-iso-countries/langs/en.json'
import esLocale from 'i18n-iso-countries/langs/es.json'
import ruLocale from 'i18n-iso-countries/langs/ru.json'
import ukLocale from 'i18n-iso-countries/langs/uk.json'
import viLocale from 'i18n-iso-countries/langs/vi.json'
import { Check, ChevronsUpDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getCountries } from '@/api/countries'
import type { CountryOption } from '@/api/countries'

import { supportedLocales } from '@/lib/locale-url'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

// Register locales
countries.registerLocale(enLocale)
countries.registerLocale(esLocale)
countries.registerLocale(ruLocale)
countries.registerLocale(ukLocale)
countries.registerLocale(viLocale)

interface CountrySelectProps {
  /** Pair it with a label's htmlFor: a combobox takes no name from its contents. */
  id?: string
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  showPhonePrefix?: boolean
  'data-testid'?: string
}

/**
 * Searchable country dropdown select component using ISO 3166-1 alpha-2 codes.
 * Uses i18n-iso-countries for the country list and cmdk for search functionality.
 */
export function CountrySelect({
  id,
  value,
  onValueChange,
  placeholder,
  disabled = false,
  className,
  showPhonePrefix = true,
  'data-testid': dataTestId,
}: CountrySelectProps) {
  const { t, i18n } = useTranslation(['common'])
  const [open, setOpen] = React.useState(false)
  const [countriesFromApi, setCountriesFromApi] = React.useState<CountryOption[]>([])
  const locale = i18n.resolvedLanguage ?? i18n.language

  const lang = countryLanguage(locale)

  React.useEffect(() => {
    let active = true

    const loadCountries = async () => {
      try {
        const result = await getCountries()
        if (active) {
          setCountriesFromApi(result)
        }
      } catch {
        if (active) {
          setCountriesFromApi([])
        }
      }
    }

    void loadCountries()

    return () => {
      active = false
    }
  }, [locale])

  // Get all countries as { code: name } object
  const countryNames = React.useMemo(() => countries.getNames(lang, { select: 'official' }), [lang])

  const mergedCountries = React.useMemo(() => {
    if (countriesFromApi.length === 0) {
      return Object.entries(countryNames).map(([code, name]) => ({
        code,
        name,
        phonePrefix: null as string | null,
      }))
    }

    return countriesFromApi.map((country) => ({
      code: country.code,
      name: country.name || countryNames[country.code] || country.code,
      phonePrefix: country.phone_prefix,
    }))
  }, [countriesFromApi, countryNames])

  // Sort countries alphabetically by name, but put Vietnam first as default
  const sortedCountries = React.useMemo(() => {
    return [...mergedCountries].sort((a, b) => {
      // Vietnam first
      if (a.code === 'VN') return -1
      if (b.code === 'VN') return 1
      // Then alphabetically
      return a.name.localeCompare(b.name)
    })
  }, [mergedCountries])

  // Get the display name for the current value
  const selectedCountry = value
    ? sortedCountries.find((country) => country.code === value)
    : undefined
  const selectedCountryLabel = selectedCountry
    ? `${selectedCountry.name}${showPhonePrefix && selectedCountry.phonePrefix ? ` (${selectedCountry.phonePrefix})` : ''}`
    : undefined

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            'w-full justify-between font-normal',
            !value && 'text-muted-foreground',
            className
          )}
          disabled={disabled}
          data-testid={dataTestId}
        >
          {selectedCountryLabel ?? (placeholder || t('common:location.selectCountry'))}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
        <Command>
          <CommandInput placeholder={t('common:location.searchCountry')} />
          <CommandList>
            <CommandEmpty>{t('common:location.noCountryFound')}</CommandEmpty>
            <CommandGroup>
              {sortedCountries.map((country) => (
                <CommandItem
                  key={country.code}
                  value={`${country.name} ${country.code} ${country.phonePrefix ?? ''}`}
                  onSelect={() => {
                    onValueChange?.(country.code)
                    setOpen(false)
                  }}
                >
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      value === country.code ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {country.name}
                  {showPhonePrefix && country.phonePrefix ? (
                    <span className="ml-2 text-muted-foreground">{country.phonePrefix}</span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function countryLanguage(locale: string) {
  const base = locale.split('-')[0]
  return supportedLocales.find((supported) => supported === base) ?? 'en'
}

/**
 * Get country name from ISO code in the given locale
 */
export function getCountryName(code: string, locale: string): string {
  return countries.getName(code, countryLanguage(locale), { select: 'official' }) ?? code
}

/**
 * Check if a string is a valid ISO 3166-1 alpha-2 country code
 */
export function isValidCountryCode(code: string): boolean {
  return countries.isValid(code)
}

export default CountrySelect
