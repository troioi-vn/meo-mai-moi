import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useNavigate } from 'react-router-dom'
import { PetCard } from '@/components/pets/PetCard'
import { PetCardCompact } from '@/components/pets/PetCardCompact'
import { PetCardGrid, PetCardGridSkeleton } from '@/components/pets/PetCardGrid'
import { LitterCard } from '@/components/pets/LitterCard'
import { LitterCardCompact } from '@/components/pets/LitterCardCompact'
import { groupPetsByLitter } from '@/components/pets/litterGrouping'
import {
  Cat,
  SlidersHorizontal,
  ArrowDownNarrowWide,
  ArrowDownWideNarrow,
  RotateCcw,
  Grid2x2,
  SquareSquare,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { LoadingState } from '@/components/ui/LoadingState'
import type { Pet, PetType } from '@/types/pet'
import { useAuth } from '@/hooks/use-auth'
import { useTranslation } from 'react-i18next'
import { FilterChip, ToggleButton } from '@/components/ui/filter-controls'
import { cn } from '@/lib/utils'
import { PageContainer } from '@/components/layout/PageLayout'
import { PageEmptyState } from '@/components/layout/PageEmptyState'
import {
  usePetFilter,
  type PetFilterState,
  type SortBy,
  type RelationshipFilter,
} from '@/hooks/use-pet-filter'
import { useOfflinePetSession } from '@/hooks/use-offline-pet-session'
import { useGroupContext } from '@/hooks/use-group-context'
import { GroupContextSelector } from '@/components/groups/GroupContextSelector'
import { PetSelectionToolbar } from '@/components/groups/PetSelectionToolbar'
import { AddPetSplitButton, AddFirstPetSplitButton } from '@/components/pets/AddPetSplitButton'
import type { GroupSummary } from '@/api/groups'
import type { GroupContextSelection } from '@/lib/group-context'
import { deriveMyPetsView } from './my-pets-view'

const RELATIONSHIP_TYPES: RelationshipFilter[] = ['owner', 'foster', 'editor', 'viewer']

const VIEW_CHOICE_KEY = 'my-pets-view-choice'
type ViewChoice = 'compact' | 'expanded'

function isOwnedPet(pet: Pet, userId?: number): boolean {
  if (pet.viewer_permissions?.is_owner) return true
  if (userId == null) return false
  if (pet.relationships?.some((r) => r.relationship_type === 'owner' && r.user_id === userId)) {
    return true
  }
  const petOwnerId = pet.created_by ?? pet.user_id
  return petOwnerId === userId
}

export default function MyPetsPage() {
  const { t } = useTranslation(['pets', 'groups', 'common'])
  const { isAuthenticated, isLoading, user } = useAuth()
  const {
    groups,
    hasGroups,
    selection: groupSelection,
    setSelection: setGroupSelection,
    activeGroupId,
    groupsSwitchingDisabled,
    isLoadingGroups,
    isOnline,
  } = useGroupContext()
  const {
    canBrowsePetsOffline,
    hasOfflinePetSession,
    data: rawSectionsData,
    isLoading: loading,
    isError,
  } = useOfflinePetSession(activeGroupId)
  const [showAll, setShowAll] = useState(false)
  const [filterOpen, setFilterOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('my-pets-filter-open') === 'true'
    } catch {
      return false
    }
  })
  // Only an explicit click on the view toggle is stored; without one the view follows the pet count
  const [viewChoice, setViewChoice] = useState<ViewChoice | null>(() => {
    try {
      const stored = localStorage.getItem(VIEW_CHOICE_KEY)
      return stored === 'compact' || stored === 'expanded' ? stored : null
    } catch {
      return null
    }
  })
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedPetIds, setSelectedPetIds] = useState<Set<number>>(() => new Set())
  const { filter, updateFilter, resetFilter, isActive } = usePetFilter()
  const navigate = useNavigate()

  const adminGroups = useMemo(() => groups.filter((g) => g.viewer_role === 'admin'), [groups])

  useEffect(() => {
    try {
      localStorage.setItem('my-pets-filter-open', String(filterOpen))
    } catch {
      // ignore storage errors
    }
  }, [filterOpen])

  if (!isOnline && selectionMode) {
    setSelectionMode(false)
    setSelectedPetIds(new Set())
  }

  const enterSelection = (initialPetId?: number) => {
    if (!isOnline) return
    setSelectionMode(true)
    if (initialPetId != null) {
      setSelectedPetIds(new Set([initialPetId]))
    }
  }

  const exitSelection = () => {
    setSelectionMode(false)
    setSelectedPetIds(new Set())
  }

  const togglePetSelected = (petId: number) => {
    setSelectedPetIds((prev) => {
      const next = new Set(prev)
      if (next.has(petId)) next.delete(petId)
      else next.add(petId)
      return next
    })
  }

  if (isLoading) {
    return <LoadingState message={t('pets:messages.loadingAuth')} />
  }

  if (!isAuthenticated && !canBrowsePetsOffline) {
    return <LoadingState message={t('pets:messages.loginRequired')} />
  }

  const hasActiveFilters = isActive || groupSelection !== 'all'
  const {
    visibleSections,
    totalPetCount,
    activePetCount,
    uniquePetTypes,
    hasHiddenOwned,
    allFilteredOut,
  } = deriveMyPetsView({ data: rawSectionsData, filter, showAll, hasActiveFilters })
  const hasAnyPets = totalPetCount > 0
  const isEmptyGroupContext = activeGroupId != null && !hasAnyPets
  const canOpenFilters = totalPetCount > 1 || hasGroups
  const compact = viewChoice == null ? activePetCount > 1 : viewChoice === 'compact'

  if (!isOnline && !hasAnyPets) {
    return (
      <PageContainer width="wide">
        <div className="space-y-4">
          <p role="status">{t('common:status.connectionLost')}</p>
          <AddPetSplitButton isOnline={false} />
        </div>
      </PageContainer>
    )
  }

  const groupContextSelector = (
    <GroupContextSelector
      groups={groups}
      selection={groupSelection}
      onSelectionChange={setGroupSelection}
      disabled={groupsSwitchingDisabled}
      className="justify-center"
    />
  )
  const isLoadingPetList = loading || (isOnline && !hasAnyPets && isLoadingGroups)
  if (isLoadingPetList || isError || !rawSectionsData) {
    return (
      <PageContainer width="wide" className="space-y-4">
        {groupContextSelector}
        {isLoadingPetList ? (
          <PetCardGridSkeleton
            compact={compact}
            className={compact ? undefined : 'gap-8'}
            label={t('pets:messages.loadingPets')}
            labelTestId="loading-spinner"
          />
        ) : (
          <p role="alert" className="text-destructive">
            {t('pets:messages.fetchError')}
          </p>
        )}
      </PageContainer>
    )
  }

  if (!hasAnyPets && activeGroupId == null && !selectionMode) {
    return (
      <PageContainer width="wide">
        <PageEmptyState
          icon={Cat}
          title={t('pets:messages.noPetsYetDescription')}
          description={t('pets:messages.noPetsYetHint')}
          action={<AddFirstPetSplitButton isOnline={isOnline} />}
        />
        {groupContextSelector}
      </PageContainer>
    )
  }

  const toggleView = () => {
    const next: ViewChoice = compact ? 'expanded' : 'compact'
    setViewChoice(next)
    try {
      localStorage.setItem(VIEW_CHOICE_KEY, next)
    } catch {
      // ignore storage errors
    }
  }

  const resetAllFilters = () => {
    resetFilter()
    setGroupSelection('all')
  }

  const sectionTitles = {
    fostering_active: t('pets:sections.fostering_active'),
    shared: t('pets:sections.shared'),
    fostering_past: t('pets:sections.fostering_past'),
    group_past: t('pets:sections.group_past'),
  } satisfies Record<Exclude<keyof typeof visibleSections, 'owned'>, string>
  const titledSections = Object.keys(sectionTitles) as (keyof typeof sectionTitles)[]

  const sectionGridProps = {
    compact: selectionMode || compact,
    selectionMode,
    selectedPetIds,
    userId: user?.id,
    onToggleSelect: togglePetSelected,
    onLongPressEnterSelection: enterSelection,
    filter,
  }

  return (
    <PageContainer width="wide">
      {selectionMode ? (
        <div className="mb-6">
          <PetSelectionToolbar
            selectedCount={selectedPetIds.size}
            onExitSelection={exitSelection}
            selectedPetIds={[...selectedPetIds]}
            adminGroups={adminGroups}
          />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-foreground">{t('pets:title')}</h1>
            {(hasAnyPets || hasGroups) && (
              <TooltipProvider>
                <div className="flex items-center gap-1">
                  {canOpenFilters && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => {
                            setFilterOpen((v) => !v)
                          }}
                          className={cn(
                            'relative p-1.5 rounded-md transition-all duration-200 hover:bg-muted',
                            filterOpen || hasActiveFilters
                              ? 'text-primary bg-primary/10 hover:bg-primary/15'
                              : 'text-muted-foreground'
                          )}
                          aria-label={t('pets:filter.toggle')}
                          aria-expanded={filterOpen}
                        >
                          <SlidersHorizontal className="h-4 w-4" />
                          {hasActiveFilters && !filterOpen && (
                            <span className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-primary" />
                          )}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom">
                        <p>{t('pets:filter.toggle')}</p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                  {hasAnyPets && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={toggleView}
                          className="p-1.5 rounded-md text-muted-foreground transition-all duration-200 hover:bg-muted"
                          aria-label={
                            compact ? t('pets:filter.viewExpanded') : t('pets:filter.viewCompact')
                          }
                        >
                          {compact ? (
                            <SquareSquare className="h-4 w-4" />
                          ) : (
                            <Grid2x2 className="h-4 w-4" />
                          )}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom">
                        <p>
                          {compact ? t('pets:filter.viewExpanded') : t('pets:filter.viewCompact')}
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
              </TooltipProvider>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasOfflinePetSession && hasAnyPets && <AddPetSplitButton isOnline={isOnline} />}
          </div>
        </div>
      )}

      {filterOpen && canOpenFilters && !selectionMode && (
        <div className="mb-8 animate-in slide-in-from-top-2 fade-in duration-200">
          <PetFilterPanel
            totalPetCount={totalPetCount}
            uniquePetTypes={uniquePetTypes}
            filter={filter}
            updateFilter={updateFilter}
            resetFilter={resetAllFilters}
            isActive={hasActiveFilters}
            groups={groups}
            groupSelection={groupSelection}
            onGroupSelectionChange={setGroupSelection}
            groupsSwitchingDisabled={groupsSwitchingDisabled}
            isOnline={isOnline}
          />
        </div>
      )}

      <div className="space-y-10">
        {(visibleSections.owned.length > 0 || hasHiddenOwned) && (
          <section>
            {visibleSections.owned.length > 0 && (
              <SectionGrid pets={visibleSections.owned} {...sectionGridProps} />
            )}
            {hasHiddenOwned && (
              <div
                className={cn(
                  'flex items-center gap-2',
                  visibleSections.owned.length > 0 && 'mt-4'
                )}
              >
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className="flex items-center gap-2">
                        <Switch
                          id="show-all"
                          checked={showAll}
                          onCheckedChange={setShowAll}
                          className="scale-75"
                        />
                        <label htmlFor="show-all" className="text-xs font-medium cursor-pointer">
                          {t('pets:showAll')}
                        </label>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>{t('pets:includesDeceasedAndArchived')}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            )}
          </section>
        )}

        {titledSections.map((section) => {
          const pets = visibleSections[section]
          if (pets.length === 0) return null

          return (
            <section key={section}>
              <h2 className="text-2xl font-semibold mb-3">{sectionTitles[section]}</h2>
              <SectionGrid pets={pets} {...sectionGridProps} />
            </section>
          )
        })}

        {allFilteredOut && (
          <p className="text-center text-muted-foreground py-8">{t('pets:filter.noResults')}</p>
        )}

        {isEmptyGroupContext && (
          <PageEmptyState
            heading="h2"
            icon={Users}
            title={t('groups:emptyGroup.title')}
            description={t('groups:emptyGroup.description')}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setGroupSelection('all')
                    enterSelection()
                  }}
                >
                  {t('groups:emptyGroup.addPets')}
                </Button>
                <Button
                  onClick={() => {
                    void navigate(`/groups/${String(activeGroupId)}/settings`)
                  }}
                >
                  {t('groups:emptyGroup.settings')}
                </Button>
              </div>
            }
          />
        )}
      </div>
    </PageContainer>
  )
}

// ─── Filter panel ─────────────────────────────────────────────────────────────

interface PetFilterPanelProps {
  totalPetCount: number
  uniquePetTypes: PetType[]
  filter: PetFilterState
  updateFilter: (updates: Partial<PetFilterState>) => void
  resetFilter: () => void
  isActive: boolean
  groups: GroupSummary[]
  groupSelection: GroupContextSelection
  onGroupSelectionChange: (selection: GroupContextSelection) => void
  groupsSwitchingDisabled: boolean
  isOnline: boolean
}

function PetFilterPanel({
  totalPetCount,
  uniquePetTypes,
  filter,
  updateFilter,
  resetFilter,
  isActive,
  groups,
  groupSelection,
  onGroupSelectionChange,
  groupsSwitchingDisabled,
  isOnline,
}: PetFilterPanelProps) {
  const { t } = useTranslation(['pets', 'groups'])

  if (totalPetCount <= 1 && groups.length === 0) {
    return null
  }

  const togglePetType = (id: number) => {
    const newIds = filter.petTypeIds.includes(id)
      ? filter.petTypeIds.filter((i) => i !== id)
      : [...filter.petTypeIds, id]
    updateFilter({ petTypeIds: newIds })
  }

  const toggleRelationship = (rel: RelationshipFilter) => {
    const newRels = filter.relationships.includes(rel)
      ? filter.relationships.filter((r) => r !== rel)
      : [...filter.relationships, rel]
    updateFilter({ relationships: newRels })
  }

  const hasTypeFilter = uniquePetTypes.length > 1
  const hasPetFilters = totalPetCount > 1

  return (
    <div className="rounded-xl border bg-card/60 shadow-sm backdrop-blur-sm overflow-hidden">
      {/* Single row on desktop, stacked groups on mobile */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:divide-x sm:divide-border">
        {groups.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <span className="shrink-0 text-xs font-medium text-muted-foreground">
              {t('groups:title')}
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <GroupContextSelector
                groups={groups}
                selection={groupSelection}
                onSelectionChange={onGroupSelectionChange}
                disabled={groupsSwitchingDisabled}
              />
              {!isOnline && (
                <p className="text-xs text-muted-foreground">{t('groups:offline.fallbackHint')}</p>
              )}
            </div>
          </div>
        )}

        {/* ── Pet type chips ─────────────────────────────────── */}
        {hasPetFilters && hasTypeFilter && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <span className="shrink-0 text-xs font-medium text-muted-foreground">
              {t('filter.petType')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {uniquePetTypes.map((pt) => (
                <FilterChip
                  key={pt.id}
                  label={pt.name}
                  active={filter.petTypeIds.includes(pt.id)}
                  onClick={() => {
                    togglePetType(pt.id)
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* ── Relationship chips ─────────────────────────────── */}
        {hasPetFilters && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <span className="shrink-0 text-xs font-medium text-muted-foreground">
              {t('filter.relationship')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {RELATIONSHIP_TYPES.map((rel) => (
                <FilterChip
                  key={rel}
                  label={t(`filter.relationshipTypes.${rel}`)}
                  active={filter.relationships.includes(rel)}
                  onClick={() => {
                    toggleRelationship(rel)
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* ── Sort by + direction ────────────────────────────── */}
        {hasPetFilters && (
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-1">
            <span className="shrink-0 text-xs font-medium text-muted-foreground">
              {t('filter.sortBy')}
            </span>
            <Select
              value={filter.sortBy}
              onValueChange={(v) => {
                updateFilter({ sortBy: v as SortBy })
              }}
            >
              <SelectTrigger className="h-7 w-44 border-0 bg-muted/60 text-sm shadow-none focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="created_at">{t('filter.sortByOptions.created_at')}</SelectItem>
                <SelectItem value="age">{t('filter.sortByOptions.age')}</SelectItem>
                <SelectItem value="name">{t('filter.sortByOptions.name')}</SelectItem>
                <SelectItem value="birthday">{t('filter.sortByOptions.birthday')}</SelectItem>
                <SelectItem value="vaccination_due">
                  {t('filter.sortByOptions.vaccination_due')}
                </SelectItem>
              </SelectContent>
            </Select>

            {/* Segmented direction toggle */}
            <div className="flex overflow-hidden rounded-md border bg-muted/40">
              <ToggleButton
                icon={<ArrowDownNarrowWide className="h-3.5 w-3.5" />}
                label={t('filter.sortDirection.asc')}
                active={filter.sortDirection === 'asc'}
                onClick={() => {
                  updateFilter({ sortDirection: 'asc' })
                }}
              />
              <div className="w-px bg-border" />
              <ToggleButton
                icon={<ArrowDownWideNarrow className="h-3.5 w-3.5" />}
                label={t('filter.sortDirection.desc')}
                active={filter.sortDirection === 'desc'}
                onClick={() => {
                  updateFilter({ sortDirection: 'desc' })
                }}
              />
            </div>
          </div>
        )}

        {/* ── Reset ─────────────────────────────────────────── */}
        {isActive && (
          <div className="px-3 py-3 sm:self-stretch flex items-center">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={resetFilter}
                    className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t('filter.reset')}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="left">
                  <p>{t('filter.reset')}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        )}
      </div>
    </div>
  )
}

function SectionGrid({
  pets,
  compact = false,
  selectionMode = false,
  selectedPetIds,
  userId,
  onToggleSelect,
  onLongPressEnterSelection,
  filter,
}: {
  pets: Pet[]
  compact?: boolean
  selectionMode?: boolean
  selectedPetIds?: Set<number>
  userId?: number
  onToggleSelect?: (petId: number) => void
  onLongPressEnterSelection?: (petId: number) => void
  filter?: PetFilterState
}) {
  // Selection mode is exempt: render members individually so they remain selectable
  if (selectionMode) {
    if (compact) {
      return (
        <PetCardGrid compact>
          {pets.map((pet) => {
            const selectable = isOwnedPet(pet, userId)
            return (
              <PetCardCompact
                key={pet.id}
                pet={pet}
                selectionMode={selectionMode}
                selected={selectedPetIds?.has(pet.id) ?? false}
                selectable={selectable}
                onToggleSelect={() => {
                  onToggleSelect?.(pet.id)
                }}
                onLongPressEnterSelection={() => {
                  if (selectable) onLongPressEnterSelection?.(pet.id)
                }}
              />
            )
          })}
        </PetCardGrid>
      )
    }
    return (
      <PetCardGrid className="gap-8">
        {pets.map((pet) => {
          const selectable = isOwnedPet(pet, userId)
          return (
            <PetCard
              key={pet.id}
              pet={pet}
              showPrivateHealthSummary
              selectionMode={selectionMode}
              selected={selectedPetIds?.has(pet.id) ?? false}
              selectable={selectable}
              onToggleSelect={() => {
                onToggleSelect?.(pet.id)
              }}
              onLongPressEnterSelection={() => {
                if (selectable) onLongPressEnterSelection?.(pet.id)
              }}
            />
          )
        })}
      </PetCardGrid>
    )
  }

  const items = groupPetsByLitter(
    pets,
    filter ? { sortBy: filter.sortBy, sortDirection: filter.sortDirection } : undefined
  )

  if (compact) {
    return (
      <PetCardGrid compact>
        {items.map((item) => {
          if (item.type === 'litter') {
            return <LitterCardCompact key={`litter-${String(item.litterId)}`} group={item} />
          }
          const pet = item.pet
          const selectable = isOwnedPet(pet, userId)
          return (
            <PetCardCompact
              key={pet.id}
              pet={pet}
              selectionMode={selectionMode}
              selected={selectedPetIds?.has(pet.id) ?? false}
              selectable={selectable}
              onToggleSelect={() => {
                onToggleSelect?.(pet.id)
              }}
              onLongPressEnterSelection={() => {
                if (selectable) onLongPressEnterSelection?.(pet.id)
              }}
            />
          )
        })}
      </PetCardGrid>
    )
  }
  return (
    <PetCardGrid className="gap-8">
      {items.map((item) => {
        if (item.type === 'litter') {
          return <LitterCard key={`litter-${String(item.litterId)}`} group={item} />
        }
        const pet = item.pet
        const selectable = isOwnedPet(pet, userId)
        return (
          <PetCard
            key={pet.id}
            pet={pet}
            showPrivateHealthSummary
            selectionMode={selectionMode}
            selected={selectedPetIds?.has(pet.id) ?? false}
            selectable={selectable}
            onToggleSelect={() => {
              onToggleSelect?.(pet.id)
            }}
            onLongPressEnterSelection={() => {
              if (selectable) onLongPressEnterSelection?.(pet.id)
            }}
          />
        )
      })}
    </PetCardGrid>
  )
}

// Legacy component alias for backward compatibility
export const MyCatsPage = MyPetsPage
