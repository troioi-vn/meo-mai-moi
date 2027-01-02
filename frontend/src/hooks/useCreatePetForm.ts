import { useState } from 'react'
import { useInputsChanged } from '@/hooks/use-inputs-changed'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useGetPetTypes } from '@/api/generated/pet-types/pet-types'
import type { PetType, Category, City } from '@/types/pet'
import type { PetSex } from '@/api/generated/model/petSex'
import { useNetworkStatus } from '@/hooks/use-network-status'
import { toast } from '@/lib/i18n-toast'
import { useDirtyFormState } from '@/hooks/use-app-update'
import { isOfflineWriteNetworkError, markOfflineForWriteReplay } from '@/lib/offline-mutations'
import {
  createPetOffline,
  createPetOnline,
  entityVersionFromPet,
  updatePetOffline,
  updatePetOnline,
} from '@/lib/pet-offline-writes'
import { useProjectedPet } from '@/hooks/use-projected-pets'
import { cityName } from '@/lib/city-name'

const PREFS_STORAGE_KEY = 'meo_mai_moi_pet_prefs'

interface PetPreferences {
  pet_type_id: number | null
  country: string
  city: string
  city_id: number | null
  city_selected: City | null
}

const getStoredPreferences = (): PetPreferences | null => {
  try {
    const stored = localStorage.getItem(PREFS_STORAGE_KEY)
    return stored ? (JSON.parse(stored) as PetPreferences) : null
  } catch (err) {
    console.error('Failed to parse pet preferences:', err)
    return null
  }
}

const storePreferences = (formData: CreatePetFormData) => {
  try {
    const prefs: PetPreferences = {
      pet_type_id: formData.pet_type_id,
      country: formData.country,
      city: formData.city,
      city_id: formData.city_id,
      city_selected: formData.city_selected,
    }
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs))
  } catch (err) {
    console.error('Failed to store pet preferences:', err)
  }
}

const createInitialPetFormData = (): CreatePetFormData => {
  const prefs = getStoredPreferences()
  const today = new Date()

  return {
    name: '',
    sex: 'not_specified',
    birthday: '',
    birthday_year: String(today.getFullYear()),
    birthday_month: String(today.getMonth() + 1),
    birthday_day: '',
    birthday_precision: 'unknown',
    country: prefs?.country ?? 'VN',
    state: '',
    city: prefs?.city ?? '',
    city_id: prefs?.city_id ?? null,
    city_selected: prefs?.city_selected ?? null,
    address: '',
    description: '',
    pet_type_id: prefs?.pet_type_id ?? null,
    categories: [],
  }
}

export interface FormErrors {
  name?: string
  birthday?: string
  birthday_year?: string
  birthday_month?: string
  birthday_day?: string
  birthday_precision?: string
  country?: string
  state?: string
  city?: string
  address?: string
  description?: string
  pet_type_id?: string
}

export interface CreatePetFormData {
  name: string
  sex: PetSex
  birthday: string // exact date only when precision=day
  birthday_year: string
  birthday_month: string
  birthday_day: string
  birthday_precision: 'day' | 'month' | 'year' | 'unknown'
  country: string
  state: string
  city: string
  city_id: number | null
  city_selected: City | null
  address: string
  description: string
  pet_type_id: number | null
  categories: Category[]
}

export const ROUTES = {
  MY_PETS: '/',
} as const

export const validatePetForm = (
  formData: CreatePetFormData,
  t: (key: string) => string
): FormErrors => {
  const newErrors: FormErrors = {}

  if (!formData.name.trim()) {
    newErrors.name = t('pets:validation.nameRequired')
  }

  const currentYear = new Date().getFullYear()
  const validateYear = (year: string) => {
    const y = parseInt(year)
    return !isNaN(y) && y >= 1900 && y <= currentYear
  }
  const validateMonth = (month: string) => {
    const m = parseInt(month)
    return !isNaN(m) && m >= 1 && m <= 12
  }
  const validateDay = (day: string) => {
    const d = parseInt(day)
    return !isNaN(d) && d >= 1 && d <= 31
  }

  // Precision-specific validation
  if (formData.birthday_precision === 'day') {
    if (
      !formData.birthday.trim() &&
      (!formData.birthday_year || !formData.birthday_month || !formData.birthday_day)
    ) {
      newErrors.birthday = t('pets:validation.birthdayComponentsRequired')
    } else if (!formData.birthday.trim()) {
      if (!validateYear(formData.birthday_year)) {
        newErrors.birthday_year = t('pets:validation.invalidYear')
      }
      if (!validateMonth(formData.birthday_month)) {
        newErrors.birthday_month = t('pets:validation.invalidMonth')
      }
      if (!validateDay(formData.birthday_day)) {
        newErrors.birthday_day = t('pets:validation.invalidDay')
      }
    }
  } else if (formData.birthday_precision === 'month') {
    if (!formData.birthday_year) {
      newErrors.birthday_year = t('pets:validation.yearRequired')
    } else if (!validateYear(formData.birthday_year)) {
      newErrors.birthday_year = t('pets:validation.invalidYear')
    }

    if (!formData.birthday_month) {
      newErrors.birthday_month = t('pets:validation.monthRequired')
    } else if (!validateMonth(formData.birthday_month)) {
      newErrors.birthday_month = t('pets:validation.invalidMonth')
    }
  } else if (formData.birthday_precision === 'year') {
    if (!formData.birthday_year) {
      newErrors.birthday_year = t('pets:validation.yearRequired')
    } else if (!validateYear(formData.birthday_year)) {
      newErrors.birthday_year = t('pets:validation.invalidYear')
    }
  }
  // Country is required, other location fields are optional
  if (!formData.country.trim()) {
    newErrors.country = t('pets:validation.countryRequired')
  }
  if (!formData.pet_type_id) {
    newErrors.pet_type_id = t('pets:validation.petTypeRequired')
  }

  return newErrors
}

export interface CreatePetPayload {
  name: string
  sex: import('@/api/generated/model').PetSex
  country: string
  state?: string | null
  city_id?: number | null
  address?: string | null
  description: string
  pet_type_id: number | null
  birthday_precision: string
  category_ids?: number[]
  birthday?: string
  birthday_year?: number | null
  birthday_month?: number | null
  birthday_day?: number | null
  group_id?: number
}

export const serializeCreatePetFormData = (formData: CreatePetFormData) =>
  JSON.stringify({
    name: formData.name,
    sex: formData.sex,
    birthday: formData.birthday,
    birthday_year: formData.birthday_year,
    birthday_month: formData.birthday_month,
    birthday_day: formData.birthday_day,
    birthday_precision: formData.birthday_precision,
    country: formData.country,
    state: formData.state,
    city: formData.city,
    city_id: formData.city_id,
    city_selected: formData.city_selected
      ? {
          id: formData.city_selected.id,
          name: formData.city_selected.name,
        }
      : null,
    address: formData.address,
    description: formData.description,
    pet_type_id: formData.pet_type_id,
    categories: formData.categories
      .map((category) => category.id)
      .sort((left, right) => left - right),
  })

export const buildPetPayload = (formData: CreatePetFormData): CreatePetPayload => {
  const payload: CreatePetPayload = {
    name: formData.name,
    sex: formData.sex,
    country: formData.country,
    state: formData.state || null,
    city_id: formData.city_id ?? null,
    address: formData.address || null,
    description: formData.description,
    pet_type_id: formData.pet_type_id,
    birthday_precision: formData.birthday_precision,
    category_ids: formData.categories.map((c) => c.id),
  }

  if (formData.birthday_precision === 'day') {
    if (formData.birthday) {
      payload.birthday = formData.birthday
    } else if (formData.birthday_year && formData.birthday_month && formData.birthday_day) {
      payload.birthday_year = Number(formData.birthday_year)
      payload.birthday_month = Number(formData.birthday_month)
      payload.birthday_day = Number(formData.birthday_day)
    }
  } else if (formData.birthday_precision === 'month') {
    payload.birthday_year = formData.birthday_year ? Number(formData.birthday_year) : null
    payload.birthday_month = formData.birthday_month ? Number(formData.birthday_month) : null
  } else if (formData.birthday_precision === 'year') {
    payload.birthday_year = formData.birthday_year ? Number(formData.birthday_year) : null
  }

  return payload
}

type ExistingPet = NonNullable<ReturnType<typeof useProjectedPet>['pet']>

const petToFormData = (pet: ExistingPet): CreatePetFormData => {
  const formatDate = (dateStr: string | undefined | null): string => {
    if (!dateStr) return ''
    const iso: string = new Date(dateStr).toISOString()
    const [ymd] = iso.split('T')
    return ymd ?? ''
  }
  return {
    name: pet.name,
    sex: pet.sex ?? 'not_specified',
    // oxlint-disable-next-line @typescript-eslint/no-deprecated
    birthday: pet.birthday ? formatDate(pet.birthday) : '',
    birthday_year: pet.birthday_year ? String(pet.birthday_year) : '',
    birthday_month: pet.birthday_month ? String(pet.birthday_month) : '',
    birthday_day: pet.birthday_day ? String(pet.birthday_day) : '',
    birthday_precision: pet.birthday_precision ?? 'unknown',
    country: pet.country,
    state: pet.state ?? '',
    city: cityName(pet.city) ?? '',
    city_id: typeof pet.city === 'object' && pet.city ? pet.city.id : null,
    city_selected: typeof pet.city === 'object' ? pet.city : null,
    address: pet.address ?? '',
    description: pet.description,
    pet_type_id: pet.pet_type?.id ?? null,
    categories: (pet.categories ?? []).map((cat) => ({
      ...cat,
      usage_count: cat.usage_count ?? 0,
      created_at: cat.created_at ?? new Date().toISOString(),
      updated_at: cat.updated_at ?? new Date().toISOString(),
    })),
  }
}

export const useCreatePetForm = (
  petId?: string,
  onAfterCreate?: (petId: number) => Promise<boolean>,
  onSuccess?: () => void,
  onQueuedOfflineCreate?: (localEntityId: string) => void,
  groupId?: number
) => {
  const { t } = useTranslation(['pets', 'common'])
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isOnline = useNetworkStatus()
  const isEditMode = Boolean(petId)
  const numericPetId = petId ? parseInt(petId, 10) : 0
  const [initialFormData] = useState(createInitialPetFormData)
  const [pristineSnapshot, setPristineSnapshot] = useState(() =>
    serializeCreatePetFormData(initialFormData)
  )

  const [formData, setFormData] = useState<CreatePetFormData>(initialFormData)

  // Load pet types via React Query
  const { data: petTypesRaw, isLoading: loadingPetTypes } = useGetPetTypes()
  const petTypes: PetType[] = (petTypesRaw ?? []).map((item) => ({
    id: item.id ?? 0,
    name: item.name ?? '',
    slug: item.slug ?? '',
    description: item.description,
    is_active: true,
    is_system: false,
    display_order: 0,
    placement_requests_allowed: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }))

  const [errors, setErrors] = useState<FormErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const applyPristineFormData = (nextFormData: CreatePetFormData) => {
    setPristineSnapshot(serializeCreatePetFormData(nextFormData))
    setFormData(nextFormData)
  }

  const isDirty = serializeCreatePetFormData(formData) !== pristineSnapshot

  useDirtyFormState(isDirty)

  // Set default pet type when pet types load (non-edit mode). Done during render so the
  // form never paints without it.
  const petTypeInputsChanged = useInputsChanged([petTypesRaw, isEditMode])
  if (petTypeInputsChanged && petTypesRaw && petTypesRaw.length > 0 && !isEditMode) {
    const prefs = getStoredPreferences()
    const savedTypeId = prefs?.pet_type_id
    const savedType = savedTypeId ? petTypes.find((t) => t.id === savedTypeId) : null

    if (savedType) {
      applyPristineFormData({ ...formData, pet_type_id: savedType.id })
    } else {
      const catType = petTypes.find((t) => t.slug === 'cat')
      if (catType) {
        applyPristineFormData({ ...formData, pet_type_id: catType.id })
      }
    }
  }

  // Load existing pet data in edit mode via React Query (with offline projections)
  const { pet: existingPet, isLoading: isLoadingPet } = useProjectedPet(numericPetId)

  // Populate form data when existing pet loads, during render so the empty form never paints
  const existingPetChanged = useInputsChanged([isEditMode, existingPet])
  // The editor can open on cached data; a refetch landing after the user
  // starts typing must not reset their edits to the server values.
  if (existingPetChanged && isEditMode && existingPet && !isDirty) {
    applyPristineFormData(petToFormData(existingPet))
  }

  const updateField = (field: keyof CreatePetFormData) => (valueOrEvent: unknown) => {
    let value: unknown
    if (valueOrEvent && typeof valueOrEvent === 'object' && 'target' in valueOrEvent) {
      const { target } = valueOrEvent as {
        target: { value?: unknown }
      }
      value = target.value
    } else {
      value = valueOrEvent
    }

    setFormData((prev) => ({ ...prev, [field]: value as never }))
    // Clear field error when user starts typing
    if (errors[field as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [field as keyof FormErrors]: undefined }))
    }
  }

  const handleSubmit = async (e: React.SubmitEvent) => {
    e.preventDefault()
    setError(null)

    const newErrors = validatePetForm(formData, t)
    setErrors(newErrors)

    if (Object.keys(newErrors).length > 0) {
      return
    }

    if (!formData.pet_type_id) {
      setError(t('pets:validation.typeRequired'))
      return
    }

    setIsSubmitting(true)
    try {
      const payload = buildPetPayload(formData)

      if (!isEditMode && groupId != null) {
        payload.group_id = groupId
      }

      if (isEditMode && petId) {
        const updateData = payload as unknown as import('@/api/generated/model').Pet

        if (isOnline) {
          try {
            await updatePetOnline(queryClient, numericPetId, updateData)
          } catch (err: unknown) {
            if (!isOfflineWriteNetworkError(err)) {
              throw err
            }

            markOfflineForWriteReplay()
            await updatePetOffline(
              numericPetId,
              updateData,
              entityVersionFromPet(existingPet ?? undefined)
            )
          }
        } else {
          await updatePetOffline(
            numericPetId,
            updateData,
            entityVersionFromPet(existingPet ?? undefined)
          )
        }
      } else {
        // Store preferences for next creation
        storePreferences(formData)

        if (isOnline) {
          try {
            const newPet = await createPetOnline(
              queryClient,
              payload as unknown as import('@/api/generated/model').Pet
            )

            setPristineSnapshot(serializeCreatePetFormData(formData))

            if (onAfterCreate && newPet.id) {
              // The caller handles partial success, such as offering a photo retry.
              if (!(await onAfterCreate(newPet.id))) return
            }
          } catch (err: unknown) {
            if (groupId != null || !isOfflineWriteNetworkError(err)) {
              throw err
            }

            markOfflineForWriteReplay()
            const { localEntityId } = await createPetOffline(
              payload as unknown as import('@/api/generated/model').Pet
            )
            onQueuedOfflineCreate?.(localEntityId)
          }
        } else if (groupId != null) {
          throw new Error('Group pet creation is unavailable offline')
        } else {
          const { localEntityId } = await createPetOffline(
            payload as unknown as import('@/api/generated/model').Pet
          )
          onQueuedOfflineCreate?.(localEntityId)
        }
      }

      const successKey = isEditMode ? 'pets:messages.updateSuccess' : 'pets:messages.createSuccess'
      toast.success(t(successKey, { name: formData.name }))

      if (isEditMode && petId) {
        if (onSuccess) {
          onSuccess()
        } else {
          void navigate(`/pets/${petId}`, { replace: true })
        }
      } else if (onSuccess) {
        onSuccess()
      } else {
        void navigate(ROUTES.MY_PETS)
      }
    } catch (err: unknown) {
      const errorKey = isEditMode ? 'pets:messages.updateError' : 'pets:messages.createError'
      const errorMessage = t(errorKey)
      setError(errorMessage)
      console.error(err)

      // Handle Axios 422 error
      if (err && typeof err === 'object' && 'response' in err) {
        const axiosErr = err as {
          response: { status: number; data: { errors?: Record<string, string[]> } }
        }
        if (axiosErr.response.status === 422 && axiosErr.response.data.errors) {
          const backendErrors = axiosErr.response.data.errors
          const newFormErrors: FormErrors = {}
          Object.keys(backendErrors).forEach((key) => {
            const field = key as keyof FormErrors
            if (backendErrors[key]?.[0]) {
              newFormErrors[field] = backendErrors[key][0]
            }
          })
          setErrors(newFormErrors)
          toast.error(t('common:errors.validation'))
          return
        }
      }

      toast.error(errorKey)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCancel = () => {
    if (onSuccess) {
      onSuccess()
    } else {
      void navigate(ROUTES.MY_PETS)
    }
  }

  const updateCategories = (categories: Category[]) => {
    setFormData((prev) => ({ ...prev, categories }))
  }

  const updateCity = (city: City | null) => {
    setFormData((prev) => ({
      ...prev,
      city_selected: city,
      city_id: city?.id ?? null,
      city: city?.name ?? '',
    }))
    if (errors.city) {
      setErrors((prev) => ({ ...prev, city: undefined }))
    }
  }

  return {
    formData,
    petTypes,
    loadingPetTypes,
    errors,
    error,
    isSubmitting,
    isLoadingPet,
    updateField,
    updateCategories,
    updateCity,
    handleSubmit,
    handleCancel,
  }
}
