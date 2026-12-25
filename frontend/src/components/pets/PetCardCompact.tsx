import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, Mars, Syringe, Venus } from 'lucide-react'
import type { Pet, PetType } from '@/types/pet'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { formatPetAge, petSupportsCapability } from '@/types/pet'
import { useVaccinations } from '@/hooks/useVaccinations'
import { isVaccinationAlert, calculateVaccinationStatus } from '@/utils/vaccinationStatus'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/i18n-toast'
import { cn } from '@/lib/utils'
import { MediaImage } from '@/components/ui/MediaImage'
import { deriveImageUrl, deriveThumbUrl } from '@/utils/petImages'
import { usePendingUploads } from '@/hooks/use-pending-uploads'
import {
  getPetOfflineLocalEntityId,
  getPetOfflineOperationStatus,
} from '@/offline/projections/pets'

const LONG_PRESS_MS = 500

export type CompactPetCardPet = Pick<Pet, 'id' | 'name'> &
  Partial<Omit<Pet, 'id' | 'name' | 'pet_type'>> & {
    pet_type?: Partial<PetType> | null
  }

interface PetCardCompactProps {
  pet: CompactPetCardPet
  selectionMode?: boolean
  selected?: boolean
  /** Owned pets only — from viewer_permissions.is_owner (with legacy fallbacks). */
  selectable?: boolean
  onToggleSelect?: () => void
  onLongPressEnterSelection?: () => void
  /** Where a click goes; defaults to the pet profile. */
  href?: string
  showPrivateHealthSummary?: boolean
}

export const PetCardCompact: React.FC<PetCardCompactProps> = ({
  pet,
  selectionMode = false,
  selected = false,
  selectable = false,
  onToggleSelect,
  onLongPressEnterSelection,
  href,
  showPrivateHealthSummary = true,
}) => {
  const { t } = useTranslation(['pets', 'common', 'media', 'groups'])
  const navigate = useNavigate()
  const longPressTimer = React.useRef<number | null>(null)
  const longPressTriggered = React.useRef(false)

  const offlineLocalEntityId = getPetOfflineLocalEntityId(pet)
  const offlineOperationStatus = getPetOfflineOperationStatus(pet)
  const pendingUploads = usePendingUploads(
    offlineLocalEntityId
      ? { kind: 'pending-pet', localEntityId: offlineLocalEntityId }
      : { kind: 'pet-photo', petId: pet.id }
  )
  const pendingUpload = pendingUploads[0]
  const primaryPhoto = pet.photos?.find((photo) => photo.is_primary) ?? pet.photos?.[0]
  const imageUrl = pendingUpload?.previewUrl ?? deriveImageUrl(pet)
  const thumbUrl = pendingUpload?.previewUrl ?? deriveThumbUrl(pet)

  const petRoute = `/pets/${String(pet.id)}`
  const isDeceased = pet.status === 'deceased'
  const supportsVaccinations =
    showPrivateHealthSummary &&
    pet.viewer_permissions?.can_edit !== false &&
    petSupportsCapability(pet.pet_type, 'vaccinations')

  const hasAnyPlacementRequests = (pet.placement_requests?.length ?? 0) > 0
  const isStatusOpen = (status?: string) => {
    const s = (status ?? '').toLowerCase()
    return ['open', 'pending_transfer', 'active', 'finalized', 'pending'].includes(s)
  }
  const activePlacementRequest = pet.placement_requests
    ?.filter((req) => isStatusOpen(req.status))
    .sort((a, b) => b.id - a.id)[0]
  const hasActivePlacementRequests = Boolean(activePlacementRequest)
  const hasFulfilledPlacement = hasAnyPlacementRequests && !hasActivePlacementRequests

  const clearLongPress = () => {
    if (longPressTimer.current != null) {
      window.clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
  }

  const handlePointerDown = () => {
    if (selectionMode || !selectable || !onLongPressEnterSelection) return
    longPressTriggered.current = false
    clearLongPress()
    longPressTimer.current = window.setTimeout(() => {
      longPressTriggered.current = true
      onLongPressEnterSelection()
    }, LONG_PRESS_MS)
  }

  const handlePointerUp = () => {
    clearLongPress()
  }

  const handleSelectionActivate = () => {
    if (!selectionMode) return
    if (!selectable) {
      toast.info('groups:selectionOwnedOnly')
      return
    }
    onToggleSelect?.()
  }

  const handleClick = () => {
    if (selectionMode) {
      handleSelectionActivate()
      return
    }
    if (longPressTriggered.current) {
      longPressTriggered.current = false
      return
    }
    void navigate(href ?? petRoute)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    handleClick()
  }

  return (
    <Card
      className={cn(
        'group min-w-0 cursor-pointer gap-0 py-0 shadow-none focus-visible:ring-2 focus-visible:ring-ring',
        selectionMode && selected && 'ring-2 ring-primary',
        selectionMode && !selectable && 'opacity-60'
      )}
      data-testid={`pet-card-compact-${String(pet.id)}`}
      data-selected={selected ? 'true' : 'false'}
      data-selectable={selectable ? 'true' : 'false'}
      role="button"
      tabIndex={0}
      aria-pressed={selectionMode ? selected : undefined}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={(event) => {
        if (selectable && onLongPressEnterSelection) event.preventDefault()
      }}
    >
      <div className="@container relative aspect-square overflow-hidden">
        <MediaImage
          src={imageUrl}
          thumbSrc={thumbUrl}
          media={pendingUpload ? undefined : primaryPhoto}
          sizes="(min-width: 1280px) 20vw, (min-width: 768px) 25vw, 50vw"
          alt={t('media:alt.petPhoto', { name: pet.name })}
          aspect="square"
          className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${isDeceased ? 'grayscale' : ''}`}
          loading="lazy"
          overlay={
            selectionMode ? (
              <div className="absolute left-1 top-1">
                <Checkbox
                  checked={selected}
                  disabled={!selectable}
                  className="pointer-events-none h-3.5 w-3.5 border-background bg-background/90"
                  aria-hidden
                />
              </div>
            ) : pendingUpload ? (
              <div
                className="absolute left-1 top-1 rounded-full bg-black/65 px-1.5 py-0.5 text-[10px] font-medium leading-4 text-white"
                aria-label={t('media:upload.pending')}
              >
                <Clock className="mr-0.5 inline h-2.5 w-2.5" aria-hidden="true" />
                {t('media:upload.pending')}
              </div>
            ) : null
          }
        />
        {!selectionMode && pet.status === 'lost' && (
          <div className="absolute top-1 left-1">
            <Badge variant="destructive" className="rounded-full px-1.5 py-0 text-[10px] leading-4">
              {t('pets:status.lost')}
            </Badge>
          </div>
        )}
        {!selectionMode && pet.status === 'archived' && (
          <div className="absolute top-1 left-1">
            <Badge variant="secondary" className="rounded-full px-1.5 py-0 text-[10px] leading-4">
              {t('pets:status.archived')}
            </Badge>
          </div>
        )}
        {supportsVaccinations && <CompactVaccinationAlert petId={pet.id} />}
      </div>
      <div className="px-2 pt-1.5 pb-2">
        <div className="flex items-center gap-1">
          <p className="truncate text-sm font-semibold leading-snug" title={pet.name}>
            {pet.name}
          </p>
          {pet.sex === 'male' && (
            <Mars className="size-3.5 shrink-0 text-blue-500 dark:text-blue-300" />
          )}
          {pet.sex === 'female' && (
            <Venus className="size-3.5 shrink-0 text-pink-500 dark:text-pink-300" />
          )}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          <span aria-hidden="true">{formatPetAge(pet, t, true)}</span>
          <span className="sr-only">{formatPetAge(pet, t)}</span>
        </p>
        <div className="mt-1 flex flex-wrap gap-1 empty:hidden">
          {offlineOperationStatus && (
            <Badge variant="secondary" className="rounded-full px-1 py-0 text-[9px] leading-3">
              {t(`common:status.operation.${offlineOperationStatus}`, {
                defaultValue: t('common:status.pending'),
              })}
            </Badge>
          )}
          {hasFulfilledPlacement && (
            <Badge variant="success" className="rounded-full px-1.5 py-0 text-[10px] leading-4">
              {t('pets:status.fulfilled')}
            </Badge>
          )}
        </div>
      </div>
    </Card>
  )
}

function CompactVaccinationAlert({ petId }: { petId: number }) {
  const { t } = useTranslation('pets')
  const { items, loading, error } = useVaccinations(petId, 'active', { allPages: true })
  if (loading || error) return null

  const status = calculateVaccinationStatus(items)
  if (!isVaccinationAlert(status)) return null

  return (
    <span
      className={cn(
        'absolute bottom-1 left-1 flex max-w-[calc(100%-0.5rem)] items-center gap-0.5 rounded-lg bg-neutral-950/90 px-1 py-1 text-[10px] font-semibold leading-tight tracking-tight @min-[7rem]:bottom-1.5 @min-[7rem]:left-1.5 @min-[7rem]:gap-1 @min-[7rem]:px-1.5 @min-[7rem]:text-[11px]',
        status === 'overdue' ? 'text-red-300' : 'text-amber-300'
      )}
    >
      <Syringe aria-hidden="true" className="size-3 shrink-0" />
      <span aria-hidden="true" className="wrap-anywhere">
        {t(`profile.compactStatus.${status}`)}
      </span>
      <span className="sr-only">{t(`profile.status.${status}`)}</span>
    </span>
  )
}
