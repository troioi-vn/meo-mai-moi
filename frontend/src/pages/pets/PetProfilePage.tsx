import React, { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, Link, useSearchParams, Navigate } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { getGetPetsIdQueryKey } from '@/api/generated/pets/pets'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/hooks/use-auth'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PetProfileSkeleton } from '@/components/pets/PetProfileSkeleton'
import { ErrorState } from '@/components/ui/ErrorState'
import { PetInfoCard } from '@/components/pets/PetInfoCard'
import { PetHealthTiles, type HealthSection } from '@/components/pets/PetHealthTiles'
import { WeightHistoryCard } from '@/components/pet-health/weights/WeightHistoryCard'
import { VaccinationGuide } from '@/components/pet-health/vaccinations/VaccinationGuide'
import { UpcomingVaccinationsSection } from '@/components/pet-health/vaccinations/UpcomingVaccinationsSection'
import { MedicalRecordsSection } from '@/components/pet-health/medical/MedicalRecordsSection'
import { MicrochipsSection } from '@/components/pet-health/microchips/MicrochipsSection'
import { PetFinanceSection } from '@/components/finance/PetFinanceSection'
import { PetRelationshipsSection } from '@/components/pets/PetRelationshipsSection'
import { PlacementRequestsCard } from '@/components/pets/PlacementRequestsCard'
import { PetPhotoCarouselModal } from '@/components/pets/PetPhotoGallery'
import { petSupportsCapability, isPubliclyViewable } from '@/types/pet'
import type { Pet } from '@/types/pet'
import { useTranslation } from 'react-i18next'
import axios from 'axios'
import { useProjectedPet } from '@/hooks/use-projected-pets'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'

const getPetQueryErrorMessage = (queryError: unknown, t: (key: string) => string): string => {
  if (axios.isAxiosError(queryError) && queryError.response?.status === 404) {
    return t('pets:messages.notFound')
  }

  return 'Failed to load pet information'
}

const profileTabs = ['health', 'finances', 'people', 'placement'] as const
type ProfileTab = (typeof profileTabs)[number]

const isProfileTab = (value: string | null): value is ProfileTab =>
  profileTabs.includes(value as ProfileTab)

const scrollToHealthSection = (section: HealthSection) => {
  const target = document.getElementById(section)
  if (!target) return
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  target.focus({ preventScroll: true })
}

type EditTab = 'general' | 'details' | 'status'

const parseEditTab = (value: string | null): EditTab | null => {
  if (value === 'general' || value === 'details' || value === 'status') {
    return value
  }
  if (value === 'true' || value === '1' || value === 'yes') {
    return 'general'
  }
  return null
}

function getPetAccessFlags(pet: Pet | null | undefined) {
  const permissions = pet?.viewer_permissions
  const canEdit = Boolean(permissions?.can_edit)
  // Falls back to canEdit for a payload cached before this field existed.
  const canViewHealth = permissions?.can_view_health ?? canEdit
  const isViewer = Boolean(permissions?.is_viewer)
  const canManagePeople = Boolean(
    permissions && 'can_manage_people' in permissions && permissions.can_manage_people
  )
  // Narrower than canEdit on purpose: an editor helping with health records should
  // not be able to list the pet for rehoming. Falls back to ownership so a cached
  // payload from before this field existed still shows the owner their button.
  const canManagePlacements =
    permissions && 'can_manage_placements' in permissions
      ? Boolean(permissions.can_manage_placements)
      : Boolean(permissions?.is_owner)
  const hasCareAccess = [permissions?.is_foster, permissions?.is_sitter].includes(true)
  const hasResolvedAccess = permissions !== undefined && permissions !== null

  const normalizedViewerPermissions = permissions
    ? {
        can_edit: Boolean(permissions.can_edit),
        is_owner: Boolean(permissions.is_owner),
        is_editor: Boolean(permissions.is_editor),
        is_viewer: Boolean(permissions.is_viewer),
        can_manage_people: Boolean(permissions.can_manage_people),
      }
    : undefined

  return {
    canEdit,
    canViewHealth,
    isViewer,
    canManagePeople,
    canManagePlacements,
    hasCareAccess,
    hasResolvedAccess,
    normalizedViewerPermissions,
  }
}

function PetBreadcrumb({ petName }: { petName: string }) {
  const { t } = useTranslation(['common'])
  return (
    <div className="px-4 pt-3 md:py-3">
      <div className="max-w-5xl mx-auto">
        <Breadcrumb className="hidden md:block">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link to="/">{t('common:nav.home')}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{petName}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </div>
  )
}

const PetProfilePage: React.FC = () => {
  const { t } = useTranslation(['pets', 'common', 'groups'])
  const { id } = useParams<{ id: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const petId = id ? Number(id) : 0
  const { pet, isLoading: loading, isFetching, isError, error: queryError } = useProjectedPet(petId)
  const error = isError ? getPetQueryErrorMessage(queryError, t) : null
  const { user: currentUser } = useAuth()
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: getGetPetsIdQueryKey(petId) })
  }
  // Track vaccination updates to refresh the badge
  const [vaccinationVersion, setVaccinationVersion] = useState(0)
  const [gallery, setGallery] = useState<{ petId: number; index: number } | null>(null)
  const galleryTrigger = useRef<HTMLElement | null>(null)

  // A jump from another tab runs after the Health section has mounted.
  const pendingHealthScroll = useRef<HealthSection | null>(null)
  useEffect(() => {
    const section = pendingHealthScroll.current
    if (!section) return

    const frame = requestAnimationFrame(() => {
      pendingHealthScroll.current = null
      scrollToHealthSection(section)
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [searchParams])

  const handleVaccinationChange = () => {
    setVaccinationVersion((v) => v + 1)
  }

  const {
    canEdit,
    canViewHealth,
    isViewer,
    canManagePeople,
    canManagePlacements,
    hasCareAccess,
    hasResolvedAccess,
    normalizedViewerPermissions,
  } = getPetAccessFlags(pet)
  const accessUnresolved = Boolean(pet) && !hasResolvedAccess && isFetching
  const shouldRedirectToView =
    pet && id && !canEdit && !hasCareAccess && (isPubliclyViewable(pet) || isViewer)
  const autoEditTab = canEdit ? parseEditTab(searchParams.get('edit')) : null
  const groupAccessSources =
    pet?.viewer_permissions?.access_sources?.filter((source) => source.type === 'group') ?? []

  const handleAutoEditDone = () => {
    if (!searchParams.has('edit')) return
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('edit')
    setSearchParams(nextParams, { replace: true })
  }

  if (loading || accessUnresolved) {
    return <PetProfileSkeleton label={t('pets:messages.loadingInfo')} />
  }

  if (error) {
    return (
      <ErrorState
        error={error}
        retryText={t('common:actions.goHome')}
        onRetry={() => {
          void navigate('/')
        }}
      />
    )
  }

  if (!pet) {
    return (
      <ErrorState
        error={t('pets:messages.notFound')}
        retryText={t('common:actions.goHome')}
        onRetry={() => {
          void navigate('/')
        }}
      />
    )
  }

  if (shouldRedirectToView) {
    return <Navigate to={`/pets/${id}/view`} replace />
  }

  // Care roles keep the authenticated read-only profile even when the pet is private.
  if (!canEdit && !hasCareAccess && !isPubliclyViewable(pet) && !isViewer) {
    return (
      <div className="min-h-[calc(100vh-4rem)]">
        <PetBreadcrumb petName={pet.name} />
        <div className="px-4 pb-8">
          <div className="max-w-5xl mx-auto">
            <Card>
              <CardContent className="py-12 text-center space-y-4">
                <ShieldAlert className="h-12 w-12 mx-auto text-muted-foreground" />
                <h2 className="text-xl font-semibold text-foreground">
                  {t('pets:accessRestricted')}
                </h2>
                <p className="text-muted-foreground">{t('pets:accessRestrictedDescription')}</p>
                <Button
                  variant="outline"
                  onClick={() => {
                    void navigate('/')
                  }}
                >
                  {t('common:actions.goHome')}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    )
  }

  // A local pet can show the guide before it has a server ID for health records.
  const recordType = pet.id > 0 ? pet.pet_type : undefined
  const supportsWeight = canViewHealth && petSupportsCapability(recordType, 'weight')
  const supportsVaccinations = canViewHealth && petSupportsCapability(recordType, 'vaccinations')
  const supportsMedical = canViewHealth && petSupportsCapability(recordType, 'medical')
  const supportsMicrochips = canViewHealth && petSupportsCapability(recordType, 'microchips')
  const supportsPlacement = petSupportsCapability(recordType, 'placement')

  const guideOnly =
    pet.id < 0 &&
    canEdit &&
    pet.status !== 'deceased' &&
    petSupportsCapability(pet.pet_type, 'vaccinations')
  const supportsHealth =
    guideOnly || supportsWeight || supportsVaccinations || supportsMedical || supportsMicrochips
  const showRelationships = Boolean(pet.relationships) && (canEdit || canManagePeople)
  const showPeople = showRelationships || groupAccessSources.length > 0
  const availableTabs = profileTabs.filter(
    (tab) =>
      (tab !== 'health' || supportsHealth) &&
      (tab !== 'people' || showPeople) &&
      (tab !== 'placement' || supportsPlacement)
  )
  const requestedTab = searchParams.get('tab')
  const activeTab: ProfileTab =
    isProfileTab(requestedTab) && availableTabs.includes(requestedTab)
      ? requestedTab
      : (availableTabs[0] ?? 'finances')

  const selectTab = (tab: ProfileTab) => {
    const nextParams = new URLSearchParams(searchParams)
    if (tab === availableTabs[0]) {
      nextParams.delete('tab')
    } else {
      nextParams.set('tab', tab)
    }
    setSearchParams(nextParams, { replace: true })
  }

  const goToHealthSection = (section: HealthSection) => {
    if (activeTab === 'health') {
      scrollToHealthSection(section)
      return
    }
    pendingHealthScroll.current = section
    selectTab('health')
  }

  const handlePetUpdate = () => {
    if (petId > 0) {
      void queryClient.invalidateQueries({ queryKey: getGetPetsIdQueryKey(petId) })
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <PetBreadcrumb petName={pet.name} />

      <div className="px-4 pb-8">
        <div className="max-w-5xl mx-auto space-y-6">
          <PetInfoCard
            key={`${String(pet.id)}:${autoEditTab ?? 'none'}`}
            pet={pet}
            canEdit={canEdit}
            onPetUpdate={handlePetUpdate}
            vaccinationVersion={vaccinationVersion}
            autoEditTab={autoEditTab}
            onAutoEditDone={handleAutoEditDone}
            onOpenGallery={(index, trigger) => {
              galleryTrigger.current = trigger ?? null
              setGallery({ petId: pet.id, index })
            }}
            onVaccinationsClick={() => {
              goToHealthSection('vaccinations')
            }}
            healthSummary={
              canViewHealth && (
                <PetHealthTiles
                  key={pet.id}
                  petId={pet.id}
                  weight={supportsWeight}
                  vaccinations={supportsVaccinations}
                  medical={supportsMedical}
                  deceased={pet.status === 'deceased'}
                  onSelect={goToHealthSection}
                />
              )
            }
          />

          <Tabs
            value={activeTab}
            onValueChange={(value) => {
              if (isProfileTab(value)) selectTab(value)
            }}
            className="min-w-0"
          >
            <div className="max-w-full overflow-x-auto border-b scrollbar-none">
              <TabsList
                variant="line"
                aria-label={t('pets:profile.navigation')}
                className="h-11 min-w-max justify-start p-0"
              >
                {availableTabs.map((tab) => (
                  <TabsTrigger
                    key={tab}
                    value={tab}
                    className="flex-none px-2.5 group-data-horizontal/tabs:after:bottom-0 sm:px-4"
                  >
                    {t(`pets:profile.${tab}`)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            {supportsHealth && (
              <TabsContent value="health" className="space-y-6 pt-4">
                {supportsWeight && (
                  <div id="weight" tabIndex={-1} className="scroll-mt-24">
                    <WeightHistoryCard petId={pet.id} canEdit={canEdit} />
                  </div>
                )}
                {guideOnly && (
                  <Card id="vaccinations">
                    <CardHeader className="pb-0">
                      <CardTitle className="text-lg font-semibold">
                        {t('vaccinations.title')}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <VaccinationGuide pet={pet} />
                    </CardContent>
                  </Card>
                )}
                {supportsVaccinations && (
                  <div id="vaccinations" tabIndex={-1} className="scroll-mt-24">
                    <UpcomingVaccinationsSection
                      petId={pet.id}
                      petName={pet.name}
                      canEdit={canEdit}
                      onVaccinationChange={handleVaccinationChange}
                      species={pet.pet_type?.slug.toLowerCase()}
                    >
                      <VaccinationGuide pet={pet} />
                    </UpcomingVaccinationsSection>
                  </div>
                )}
                {supportsMedical && (
                  <div id="medical-records" tabIndex={-1} className="scroll-mt-24">
                    <MedicalRecordsSection petId={pet.id} canEdit={canEdit} />
                  </div>
                )}
                {supportsMicrochips && <MicrochipsSection petId={pet.id} canEdit={canEdit} />}
              </TabsContent>
            )}
            <TabsContent value="finances" className="pt-4">
              <PetFinanceSection petId={pet.id} />
            </TabsContent>
            {showPeople && (
              <TabsContent value="people" className="space-y-6 pt-4">
                {showRelationships && pet.relationships && (
                  <PetRelationshipsSection
                    relationships={pet.relationships}
                    petId={pet.id}
                    petName={pet.name}
                    viewerPermissions={normalizedViewerPermissions}
                    currentUserId={currentUser?.id}
                    onRelationshipsChanged={refresh}
                  />
                )}
                {groupAccessSources.length > 0 && (
                  <div data-testid="group-access-sources" className="space-y-1 px-1 text-sm">
                    <h2 className="font-medium">{t('groups:access.title')}</h2>
                    <ul className="space-y-1 text-muted-foreground">
                      {groupAccessSources.map((source) => (
                        <li key={`${String(source.id ?? source.name)}:${source.role}`}>
                          {t('groups:access.viaGroup', {
                            name: source.name ?? t('groups:detail.title'),
                            role: t(`groups:detail.role.${source.role}`),
                          })}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </TabsContent>
            )}
            {supportsPlacement && (
              <TabsContent value="placement" className="pt-4">
                <PlacementRequestsCard
                  petId={pet.id}
                  placementRequests={pet.placement_requests ?? []}
                  canManagePlacements={canManagePlacements}
                  onSuccess={refresh}
                />
              </TabsContent>
            )}
          </Tabs>
        </div>
      </div>

      {pet.photos && pet.photos.length > 0 && (
        <PetPhotoCarouselModal
          key={pet.id}
          photos={pet.photos}
          open={gallery?.petId === pet.id}
          onOpenChange={(open) => {
            if (!open) setGallery(null)
          }}
          onCloseAutoFocus={(event) => {
            const trigger = galleryTrigger.current
            galleryTrigger.current = null
            if (!trigger?.isConnected) return
            event.preventDefault()
            trigger.focus({ preventScroll: true })
          }}
          initialIndex={gallery?.index ?? 0}
          petId={pet.id}
          pet={pet}
          onPetUpdate={() => {
            void queryClient.invalidateQueries({ queryKey: getGetPetsIdQueryKey(petId) })
          }}
          showActions={canEdit}
        />
      )}
    </div>
  )
}

export default PetProfilePage
