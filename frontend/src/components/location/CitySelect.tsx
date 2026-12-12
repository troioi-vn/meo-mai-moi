import React, { useEffect, useMemo, useState, useId } from 'react'
import { useInputsChanged } from '@/hooks/use-inputs-changed'
import { CheckIcon, Loader2, PlusIcon, CircleHelp } from 'lucide-react'
import { Label } from '@/components/ui/label'
import {
  Tags,
  TagsContent,
  TagsEmpty,
  TagsGroup,
  TagsInput,
  TagsItem,
  TagsList,
  TagsTrigger,
  TagsValue,
} from '@/components/ui/shadcn-io/tags'
import { Badge } from '@/components/ui/badge'
import { getCities, postCities as createCity } from '@/api/generated/cities/cities'
import type { City } from '@/api/generated/model'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { toast } from '@/lib/i18n-toast'
import { useTranslation } from 'react-i18next'

interface BaseProps {
  country: string | null
  disabled?: boolean
  allowCreate?: boolean
  error?: string
  id?: string
  label?: string | null
}

interface SingleProps extends BaseProps {
  multiple?: false
  value: City | null
  onChange: (city: City | null) => void
}

interface MultiProps extends BaseProps {
  multiple: true
  value: City[]
  onChange: (cities: City[]) => void
  maxCities?: number
}

type Props = SingleProps | MultiProps

export const CitySelect: React.FC<Props> = (props) => {
  const { t, i18n } = useTranslation(['common'])
  const {
    country,
    disabled = false,
    allowCreate = true,
    error,
    multiple = false,
    id,
    label = t('common:location.city'),
  } = props

  const [cities, setCities] = useState<City[]>([])
  const [loading, setLoading] = useState(false)
  const [searchValue, setSearchValue] = useState('')
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState(false)
  const locale = i18n.resolvedLanguage ?? i18n.language
  const generatedId = useId()
  const inputId = id ?? generatedId

  // Reset or start loading during render; the effect below only fetches.
  const cityInputsChanged = useInputsChanged([country, locale])
  if (cityInputsChanged) {
    if (country) {
      setLoading(true)
    } else {
      setCities([])
    }
  }

  useEffect(() => {
    if (!country) return
    void getCities({ country })
      .then(setCities, (err: unknown) => {
        console.error('Failed to load cities:', err)
        toast.error('common:errors.generic')
      })
      .finally(() => {
        setLoading(false)
      })
  }, [country, locale])

  // Clear selected city if country changes
  useEffect(() => {
    if (country) {
      if (multiple) {
        const value = (props as MultiProps).value
        const validCities = value.filter((c) => c.country === country)
        if (validCities.length !== value.length) {
          ;(props as MultiProps).onChange(validCities)
        }
      } else {
        const value = (props as SingleProps).value
        if (value && value.country !== country) {
          ;(props as SingleProps).onChange(null)
        }
      }
    }
  }, [country, multiple, props])

  const handleSelect = (cityId: string) => {
    const city = cities.find((c) => String(c.id) === cityId)
    if (city?.id === undefined) return

    if (multiple) {
      const multiProps = props as MultiProps
      const value = multiProps.value
      const maxCities = multiProps.maxCities ?? 10
      const isSelected = value.some((c) => c.id === city.id)
      if (isSelected) {
        multiProps.onChange(value.filter((c) => c.id !== city.id))
      } else if (value.length < maxCities) {
        multiProps.onChange([...value, city])
      } else {
        toast.raw.error(t('common:location.maxCitiesAllowed', { count: maxCities }))
      }
    } else {
      const singleProps = props as SingleProps
      singleProps.onChange(city)
    }

    setSearchValue('')
    setOpen(false)
  }

  const handleClear = () => {
    if (multiple) {
      ;(props as MultiProps).onChange([])
    } else {
      ;(props as SingleProps).onChange(null)
    }
  }

  const handleRemove = (cityId: number | undefined) => {
    if (cityId === undefined) return
    if (multiple) {
      const multiProps = props as MultiProps
      const value = multiProps.value
      multiProps.onChange(value.filter((c) => c.id !== cityId))
    } else {
      ;(props as SingleProps).onChange(null)
    }
  }

  const handleCreateCity = async () => {
    if (!country || !searchValue.trim() || creating) return
    setCreating(true)
    try {
      const newCity = await createCity({
        name: searchValue.trim(),
        country,
      })
      setCities((prev) => [...prev, newCity])

      if (multiple) {
        const multiProps = props as MultiProps
        const value = multiProps.value
        const maxCities = multiProps.maxCities ?? 10
        if (value.length < maxCities) {
          multiProps.onChange([...value, newCity])
        }
      } else {
        ;(props as SingleProps).onChange(newCity)
      }

      setSearchValue('')
      setOpen(false)
      toast.success('common:messages.success')
    } catch (err: unknown) {
      console.error('Failed to create city:', err)
      toast.error('common:errors.generic')
    } finally {
      setCreating(false)
    }
  }

  const exactMatch = useMemo(
    () => cities.some((c) => c.name.toLowerCase() === searchValue.toLowerCase().trim()),
    [cities, searchValue]
  )
  const canCreate = allowCreate
    ? Boolean(searchValue.trim().length > 0 && !exactMatch && country && !creating && !disabled)
    : false

  if (!country) {
    return (
      <div className="space-y-2">
        {label && (
          <div className="flex items-center gap-1.5 min-h-[20px]">
            <Label
              className={`text-sm font-medium ${error ? 'text-destructive' : ''}`}
              htmlFor={inputId}
            >
              {label}
            </Label>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                  aria-label="Help"
                >
                  <CircleHelp className="h-4 w-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="text-sm" side="top">
                {t('common:location.helpText')}
              </PopoverContent>
            </Popover>
          </div>
        )}
        <div className="text-sm text-muted-foreground">
          {t('common:location.selectCountryFirst')}
        </div>
        {error && <p className="text-xs text-destructive mt-1">{error}</p>}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {label && (
        <div className="flex items-center gap-1.5 min-h-[20px]">
          <Label
            className={`text-sm font-medium ${error ? 'text-destructive' : ''}`}
            htmlFor={inputId}
          >
            {label}
          </Label>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground transition-colors"
                aria-label="Help"
              >
                <CircleHelp className="h-4 w-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="text-sm" side="top">
              {t('common:location.helpText')}
            </PopoverContent>
          </Popover>
        </div>
      )}
      <input
        id={inputId}
        className="sr-only"
        readOnly
        value={
          multiple
            ? (props.value as City[]).map((c) => c.name).join(', ')
            : ((props.value as City | null)?.name ?? '')
        }
      />
      <Tags className="w-full" open={open} onOpenChange={setOpen}>
        <TagsTrigger
          disabled={disabled}
          aria-invalid={!!error}
          className={error ? 'border-destructive' : ''}
          placeholder={
            multiple ? t('common:location.selectCities') : t('common:location.selectCity')
          }
        >
          {multiple
            ? (props.value as City[]).map((city) => {
                return (
                  <TagsValue
                    key={city.id}
                    onRemove={() => {
                      handleRemove(city.id)
                    }}
                  >
                    {city.name}
                    {!city.approved_at && (
                      <Badge variant="outline" className="ml-1 text-[10px] px-1 py-0">
                        {t('common:status.pending')}
                      </Badge>
                    )}
                  </TagsValue>
                )
              })
            : props.value && (
                <TagsValue onRemove={handleClear}>
                  {(props.value as City).name}
                  {!(props.value as City).approved_at && (
                    <Badge variant="outline" className="ml-1 text-[10px] px-1 py-0">
                      {t('common:status.pending')}
                    </Badge>
                  )}
                </TagsValue>
              )}
        </TagsTrigger>
        <TagsContent>
          <TagsInput
            placeholder={loading ? t('common:actions.loading') : t('common:location.searchCities')}
            onValueChange={setSearchValue}
            disabled={loading}
          />
          <TagsList>
            {loading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            ) : (
              <>
                <TagsEmpty>
                  {canCreate ? (
                    <button
                      className="mx-auto flex cursor-pointer items-center gap-2 text-sm"
                      onClick={() => {
                        void handleCreateCity()
                      }}
                      type="button"
                      disabled={creating}
                    >
                      {creating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <PlusIcon className="text-muted-foreground" size={14} />
                      )}
                      {t('common:actions.createWithName', {
                        name: searchValue.trim(),
                      })}
                    </button>
                  ) : (
                    t('common:location.noCitiesFound')
                  )}
                </TagsEmpty>
                <TagsGroup>
                  {cities.map((city) => {
                    const isSelected = multiple
                      ? (props.value as City[]).some((c) => c.id === city.id)
                      : (props.value as City | null)?.id === city.id
                    return (
                      <TagsItem
                        key={city.id}
                        value={String(city.id)}
                        keywords={[city.name]}
                        onSelect={handleSelect}
                      >
                        <div className="flex flex-col">
                          <span>{city.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {!city.approved_at && (
                            <Badge variant="outline" className="text-xs">
                              Pending
                            </Badge>
                          )}
                          {isSelected && <CheckIcon className="text-muted-foreground" size={14} />}
                        </div>
                      </TagsItem>
                    )
                  })}
                </TagsGroup>
              </>
            )}
          </TagsList>
        </TagsContent>
      </Tags>
      {error && <p className="text-xs text-destructive mt-1">{error}</p>}
    </div>
  )
}
