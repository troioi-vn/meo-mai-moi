import { parseISO } from 'date-fns'
import type { TFunction } from 'i18next'
import type { PetSex } from '@/api/generated/model/petSex'
import type { PetBirthdayPrecision } from '@/api/generated/model/petBirthdayPrecision'
import type { City } from '@/api/generated/model/city'
import type { ContentTranslation } from './content-translation'
import type { ResponsiveMediaFields } from './media'

export type { City }

export interface PetType {
  id: number
  name: string
  slug: string
  description?: string | null
  is_active: boolean
  is_system: boolean
  display_order: number
  placement_requests_allowed: boolean
  weight_tracking_allowed?: boolean | null
  microchips_allowed?: boolean | null
  created_at?: string
  updated_at?: string
}

export interface Category {
  id: number
  name: string
  slug: string
  pet_type_id: number
  description?: string | null
  created_by?: number | null
  approved_at?: string | null
  usage_count?: number
  created_at?: string
  updated_at?: string
  pet_type?: PetType
}

export interface PetPhoto extends ResponsiveMediaFields {
  id: number
  url: string
  thumb_url?: string | null
  medium_url?: string | null
  webp_url?: string | null
  is_primary: boolean
  processing?: boolean
}

export interface PetHealthSummary {
  latest_weight_kg?: number | null
  latest_weight_record_date?: string | null
  previous_weight_kg?: number | null
  previous_weight_record_date?: string | null
  vaccination_status?: 'up_to_date' | 'overdue' | 'due_soon' | 'unknown' | null
}

export interface PetRelationship {
  id: number
  user_id: number
  pet_id: number
  relationship_type: 'owner' | 'foster' | 'sitter' | 'editor' | 'viewer'
  start_at: string
  end_at: string | null
  created_by: number
  created_at?: string
  updated_at?: string
  user?: {
    id: number
    name: string
    email?: string
  }
}

export interface RelationshipSuggestionUser {
  id: number
  name: string
}

export type PetStatus = 'active' | 'lost' | 'deceased' | 'archived' | 'deleted'

export interface Pet {
  id: number
  name: string
  sex?: PetSex
  birthday?: string | null // Exact ISO date when precision=day; nullable otherwise
  birthday_year?: number | null
  birthday_month?: number | null
  birthday_day?: number | null
  birthday_precision?: PetBirthdayPrecision
  country: string // ISO 3166-1 alpha-2 code
  state?: string | null
  city_id?: number | null
  city?: City | string | null
  address?: string | null
  description: string
  description_locale?: string | null
  description_translation?: ContentTranslation | null
  created_by?: number | null
  user_id: number
  pet_type_id: number
  status: PetStatus
  imageUrl?: string
  photo_url?: string | null // Backend API photo URL
  photo?: { id: number; url: string } | null
  photos?: PetPhoto[] // All photos for gallery
  created_at?: string
  updated_at?: string
  pet_type?: PetType
  categories?: Category[]
  user?: {
    id: number
    name: string
    email: string
  }
  viewer_permissions?: {
    can_edit?: boolean
    /** Editors, plus foster carers, who read health records without changing them. */
    can_view_health?: boolean
    can_view_contact?: boolean
    can_delete?: boolean
    can_manage_people?: boolean
    /** Direct owner or active group member. Narrower than can_edit, which includes editors. */
    can_manage_placements?: boolean
    can_transfer_ownership?: boolean
    is_owner?: boolean
    is_editor?: boolean
    is_viewer?: boolean
    is_foster?: boolean
    is_sitter?: boolean
    access_sources?: {
      type: 'relationship' | 'group'
      role: string
      id?: number
      name?: string
    }[]
    has_active_relationship?: boolean
  } | null
  placement_requests?: PlacementRequest[]
  relationships?: PetRelationship[]
  // Convenience flag from backend (optional) used by PetCard
  placement_request_active?: boolean
  health_summary?: PetHealthSummary | null
  litter_id?: number | null
  litter?: { id?: number; name?: string } | null
}

// Re-export placement types for convenience
export type {
  PlacementRequestResponse,
  PlacementResponseStatus,
  PlacementRequestStatus,
  PlacementRequestType,
  TransferRequestStatus,
  TransferRequest,
} from './placement'
export {
  formatRequestType,
  formatStatus,
  isFosteringType,
  isTemporaryType,
  requiresHandover,
  PlacementRequestStatusLabels,
  PlacementResponseStatusLabels,
  PlacementRequestTypeLabels,
} from './placement'

import type { PlacementRequestResponse } from './placement'
import type { TransferRequest } from './placement'

export interface PlacementRequest {
  id: number
  pet_id: number
  user_id?: number
  // Support backend enums and allow arbitrary strings to avoid redundant type constituents rule
  request_type: string
  status: string
  notes?: string
  expires_at?: string
  // Optional date-range fields used by filters/tests
  start_date?: string
  end_date?: string
  // New: responses from helpers
  responses?: PlacementRequestResponse[]
  // New: up to 2 transfer requests (handover/return)
  transfer_requests?: TransferRequest[]
  pet?: Pet
  created_at?: string
  updated_at?: string
}

// Helper function to calculate age from birthday
export const calculateAge = (birthday: string): number => {
  if (!birthday) return 0
  const today = new Date()
  const birthDate = new Date(birthday)
  if (Number.isNaN(birthDate.getTime())) return 0
  let age = today.getFullYear() - birthDate.getFullYear()
  const monthDiff = today.getMonth() - birthDate.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--
  }
  return age < 0 ? 0 : age
}

// Helper to calculate years, months, and days between two dates
const calculateAgeComponents = (
  birthday: Date,
  today: Date
): { years: number; months: number; days: number } => {
  if (birthday > today) return { years: 0, months: 0, days: 0 }

  let years = today.getFullYear() - birthday.getFullYear()
  let months = today.getMonth() - birthday.getMonth()
  let days = today.getDate() - birthday.getDate()

  if (days < 0) {
    months--
    // Get days in previous month
    const prevMonth = new Date(today.getFullYear(), today.getMonth(), 0)
    days += prevMonth.getDate()
  }

  if (months < 0) {
    years--
    months += 12
  }

  return { years: Math.max(0, years), months: Math.max(0, months), days: Math.max(0, days) }
}

/**
 * Format just the birth date portion (no age) based on precision.
 * Returns null when the date cannot be determined.
 */
export function formatBirthDate(
  pet: Pick<Pet, 'birthday' | 'birthday_precision' | 'birthday_year' | 'birthday_month'>,
  locale: string
): string | null {
  const precision = pet.birthday_precision ?? (pet.birthday ? 'day' : 'unknown')
  switch (precision) {
    case 'day': {
      if (!pet.birthday) return null
      // The API sends midnight UTC; keep only the calendar day so it can't shift west of UTC.
      const d = parseISO(pet.birthday.slice(0, 10))
      if (Number.isNaN(d.getTime())) return null
      return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' })
    }
    case 'month': {
      if (!pet.birthday_year || !pet.birthday_month) return null
      const d = new Date(pet.birthday_year, pet.birthday_month - 1, 1)
      return d.toLocaleDateString(locale, { year: 'numeric', month: 'short' })
    }
    case 'year': {
      if (!pet.birthday_year) return null
      return String(pet.birthday_year)
    }
    default:
      return null
  }
}

// Returns a human friendly age/approximation string based on precision fields
export const formatPetAge = (
  pet: Pick<Pet, 'birthday' | 'birthday_year' | 'birthday_month' | 'birthday_day'> & {
    birthday_precision?: string
  },
  t: TFunction,
  compact = false
): string => {
  const yearLabel = (count: number) =>
    compact ? t('pets:age.shortYear', { count }) : t('pets:age.year', { count })
  const monthLabel = (count: number) =>
    compact ? t('pets:age.shortMonth', { count }) : t('pets:age.month', { count })
  const precision = pet.birthday_precision ?? (pet.birthday ? 'day' : 'unknown')
  const today = new Date()
  switch (precision) {
    case 'day': {
      const { birthday, birthday_year: year, birthday_month: month, birthday_day: day } = pet
      const birthDate = birthday
        ? parseISO(birthday.slice(0, 10))
        : year && month && day
          ? new Date(year, month - 1, day)
          : null
      if (birthDate) {
        if (Number.isNaN(birthDate.getTime())) return t('pets:age.unknown')
        const { years, months, days } = calculateAgeComponents(birthDate, today)

        // More than 1 year old
        if (years > 0) {
          const yearStr = yearLabel(years)
          // Show months only if there's at least 1 month
          if (months > 0) {
            const monthStr = monthLabel(months)
            return t('pets:age.yearsMonths', { years: yearStr, months: monthStr })
          }
          return yearStr
        }

        // Less than 1 year but at least 1 month
        if (months > 0) {
          return monthLabel(months)
        }

        // Less than 1 month
        return compact
          ? t('pets:age.shortDay', { count: days })
          : t('pets:age.day', { count: days })
      }
      return t('pets:age.unknown')
    }
    case 'month': {
      if (!pet.birthday_year || !pet.birthday_month) return t('pets:age.unknown')
      const years =
        today.getFullYear() -
        pet.birthday_year -
        (today.getMonth() + 1 < pet.birthday_month ? 1 : 0)
      if (years <= 0) {
        // Show months old if less than a year
        const monthsDiff =
          (today.getFullYear() - pet.birthday_year) * 12 +
          (today.getMonth() + 1 - pet.birthday_month)
        const text = monthLabel(Math.max(0, monthsDiff))
        return t('pets:age.approx', { text })
      }
      const text = yearLabel(years)
      return t('pets:age.approxSymbol', { text })
    }
    case 'year': {
      if (!pet.birthday_year) return t('pets:age.unknown')
      const years = today.getFullYear() - pet.birthday_year
      if (years <= 0) {
        return t('pets:age.lessThanYearApprox')
      }
      const text = yearLabel(years)
      return t('pets:age.approxSymbol', { text })
    }
    case 'unknown':
    default:
      return t('pets:age.unknown')
  }
}

// Statuses whose placement request still has a detail page worth opening.
const OPENABLE_PLACEMENT_STATUSES = new Set([
  'open',
  'pending_transfer',
  'active',
  'finalized',
  'pending',
])

// The placement request a pet card should point at: the newest one still live.
export const getActivePlacementRequest = (pet: Pet): PlacementRequest | undefined =>
  pet.placement_requests
    ?.filter((request) => OPENABLE_PLACEMENT_STATUSES.has(request.status.toLowerCase()))
    .sort((a, b) => b.id - a.id)[0]

// A discovery card opens the request it came from, not the pet profile behind it.
export const getPlacementRequestHref = (pet: Pet): string | undefined => {
  const request = getActivePlacementRequest(pet)

  return request ? `/requests/${String(request.id)}` : undefined
}

// Check if pet is publicly viewable (lost or has active placement request)
export const isPubliclyViewable = (pet: Pet | null): boolean => {
  if (!pet) return false
  if (pet.status === 'lost') return true
  const placementRequests = pet.placement_requests ?? []
  return placementRequests.some((pr) => pr.status === 'open')
}

// Helper function to check if a pet type supports a capability
export const petSupportsCapability = (
  petType: Partial<PetType> | null | undefined,
  capability: string
): boolean => {
  if (!petType) return false

  // For placement capability, use the database-driven field
  if (capability === 'placement') {
    return Boolean(petType.placement_requests_allowed)
  }

  // Weight capability: DB-driven flag
  if (capability === 'weight') {
    return Boolean(petType.weight_tracking_allowed)
  }
  // Microchips capability: DB-driven flag
  if (capability === 'microchips') {
    return Boolean(petType.microchips_allowed)
  }
  // Medical capability: static for now (cats supported). Backend enforces this too.
  if (capability === 'medical') {
    return petType.slug?.toLowerCase() === 'cat'
  }
  if (capability === 'vaccinations') {
    const slug = petType.slug?.toLowerCase()
    return slug === 'cat' || slug === 'dog'
  }
  // All other capabilities (ownership, comments, status_update, photos) are allowed for all pet types
  return true
}
