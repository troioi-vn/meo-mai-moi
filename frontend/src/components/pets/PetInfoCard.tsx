import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FormField } from '@/components/ui/FormField'
import { YearMonthDatePicker } from '@/components/ui/YearMonthDatePicker'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PetAge } from '@/components/pets/PetAge'
import { PetPhoto } from '@/components/pets/PetPhoto'
import { PetTypeSelect } from '@/components/pets/PetTypeSelect'
import { CategorySelect } from '@/components/pets/CategorySelect'
import { PetStatusControls } from '@/components/pets/PetStatusControls'
import { PetDangerZone } from '@/components/pets/PetDangerZone'
import { CountrySelect } from '@/components/ui/CountrySelect'
import { CitySelect } from '@/components/location/CitySelect'
import { VaccinationStatusBadge } from '@/components/pet-health/vaccinations/VaccinationStatusBadge'
import { useVaccinations } from '@/hooks/useVaccinations'
import { calculateVaccinationStatus } from '@/utils/vaccinationStatus'
import { useCreatePetForm } from '@/hooks/useCreatePetForm'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from '@/lib/i18n-toast'
import { petSupportsCapability } from '@/types/pet'
import type { Pet, PetStatus } from '@/types/pet'
import { useNetworkStatus } from '@/hooks/use-network-status'
import { isOfflineWriteNetworkError, markOfflineForWriteReplay } from '@/lib/offline-mutations'
import {
  deletePetOffline,
  deletePetOnline,
  updatePetStatusOffline,
  updatePetStatusOnline,
} from '@/lib/pet-offline-writes'

type EditTab = 'general' | 'details' | 'status'

interface PetInfoCardProps {
  pet: Pet
  canEdit: boolean
  onPetUpdate: (pet: Pet) => void
  vaccinationVersion: number
  onAvatarClick?: () => void
  onVaccinationsClick?: () => void
  autoEditTab?: EditTab | null
  onAutoEditDone?: () => void
}

export function PetInfoCard({
  pet,
  canEdit,
  onPetUpdate,
  vaccinationVersion,
  onAvatarClick,
  onVaccinationsClick,
  autoEditTab = null,
  onAutoEditDone,
}: PetInfoCardProps) {
  const [isEditing, setIsEditing] = useState(autoEditTab !== null)
  const [initialTab, setInitialTab] = useState<EditTab>(autoEditTab ?? 'general')

  if (isEditing) {
    return (
      // A stray tap on the bottom bar would leave the page and lose the draft.
      <div className="contents" data-hides-bottom-nav>
        <PetInfoCardEditor
          pet={pet}
          initialTab={initialTab}
          onPetUpdate={onPetUpdate}
          onDone={() => {
            setIsEditing(false)
            if (autoEditTab) {
              onAutoEditDone?.()
            }
          }}
          onAvatarClick={onAvatarClick}
        />
      </div>
    )
  }

  return (
    <PetInfoCardView
      pet={pet}
      canEdit={canEdit}
      onPetUpdate={onPetUpdate}
      vaccinationVersion={vaccinationVersion}
      onAvatarClick={onAvatarClick}
      onVaccinationsClick={onVaccinationsClick}
      onEdit={() => {
        setInitialTab('general')
        setIsEditing(true)
      }}
    />
  )
}

function PetInfoCardView({
  pet,
  canEdit,
  onPetUpdate,
  vaccinationVersion,
  onAvatarClick,
  onVaccinationsClick,
  onEdit,
}: {
  pet: Pet
  canEdit: boolean
  onPetUpdate: (pet: Pet) => void
  vaccinationVersion: number
  onAvatarClick?: () => void
  onVaccinationsClick?: () => void
  onEdit: () => void
}) {
  const { t } = useTranslation(['pets', 'common'])
  const isDeceased = pet.status === 'deceased'
  const supportsVaccinations = petSupportsCapability(pet.pet_type, 'vaccinations')

  return (
    <Card>
      <CardContent>
        <div className="relative">
          {canEdit && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('profile.edit', { name: pet.name })}
              title={t('profile.edit', { name: pet.name })}
              className="absolute top-0 right-0 h-11 w-11 text-muted-foreground hover:text-foreground"
              onClick={onEdit}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          )}

          <div className="flex items-center gap-4 pr-12">
            <div className="shrink-0">
              <PetPhoto
                pet={pet}
                onPhotoUpdate={(updatedPet: Pet) => {
                  onPetUpdate(updatedPet)
                }}
                showUploadControls={false}
                showPhotoCount={true}
                className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-4 border-border ${isDeceased ? 'grayscale' : ''}`}
                containerClassName="w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-full bg-transparent"
                onClick={pet.photos && pet.photos.length > 0 ? onAvatarClick : undefined}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="text-xl font-bold text-foreground break-words sm:text-2xl">
                {pet.name}
              </h1>
              <PetAge pet={pet} />
              <p className="text-sm text-muted-foreground">
                {[
                  pet.pet_type?.name,
                  pet.sex && pet.sex !== 'not_specified' ? t(`form.sexOptions.${pet.sex}`) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {supportsVaccinations && (
                <PetVaccinationStatusBadge
                  key={vaccinationVersion}
                  petId={pet.id}
                  onClick={onVaccinationsClick}
                />
              )}
            </div>
          </div>

          {pet.description && (
            <>
              <Separator className="my-4" />
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{pet.description}</p>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function PetInfoCardEditor({
  pet,
  initialTab,
  onPetUpdate,
  onDone,
  onAvatarClick,
}: {
  pet: Pet
  initialTab: EditTab
  onPetUpdate: (pet: Pet) => void
  onDone: () => void
  onAvatarClick?: () => void
}) {
  const { t } = useTranslation(['pets', 'common'])
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isOnline = useNetworkStatus()
  const [activeTab, setActiveTab] = useState<EditTab>(initialTab)

  const [currentStatus, setCurrentStatus] = useState<PetStatus | ''>(pet.status)
  const [newStatus, setNewStatus] = useState<Exclude<PetStatus, 'deleted'> | ''>(
    pet.status === 'deleted' ? 'active' : pet.status
  )
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  const {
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
  } = useCreatePetForm(String(pet.id), undefined, () => {
    onDone()
    onPetUpdate(pet)
  })

  const handleUpdateStatusClick = async () => {
    if (!newStatus) {
      toast.error(t('pets:messages.selectStatus'))
      return
    }
    try {
      setIsUpdatingStatus(true)

      if (isOnline) {
        try {
          await updatePetStatusOnline(queryClient, pet.id, newStatus)
        } catch (err: unknown) {
          if (!isOfflineWriteNetworkError(err)) {
            throw err
          }

          markOfflineForWriteReplay()
          await updatePetStatusOffline(pet.id, newStatus)
        }
      } else {
        await updatePetStatusOffline(pet.id, newStatus)
      }

      setCurrentStatus(newStatus)
      toast.success(t('pets:messages.statusUpdated'))
      onDone()
      onPetUpdate({ ...pet, status: newStatus })
    } catch {
      toast.error(t('pets:messages.updateStatusError'))
    } finally {
      setIsUpdatingStatus(false)
    }
  }

  const handleDeletePetClick = async () => {
    try {
      setIsDeleting(true)
      if (isOnline) {
        try {
          await deletePetOnline(queryClient, pet.id)
        } catch (err: unknown) {
          if (!isOfflineWriteNetworkError(err)) {
            throw err
          }

          markOfflineForWriteReplay()
          await deletePetOffline(pet.id)
        }
      } else {
        await deletePetOffline(pet.id)
      }

      toast.success(t('pets:messages.removed'))
      void navigate('/', { replace: true })
    } catch {
      toast.error(t('pets:messages.removeError'))
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <Card>
      <CardContent className="pt-6">
        {isLoadingPet ? (
          <p className="text-sm text-muted-foreground py-4">{t('common:messages.loading')}</p>
        ) : (
          <form
            onSubmit={(e) => {
              void handleSubmit(e)
            }}
            className="space-y-6"
            noValidate
          >
            <Tabs
              value={activeTab}
              onValueChange={(v) => {
                setActiveTab(v as EditTab)
              }}
              className="space-y-4"
            >
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="general">{t('pets:tabs.general')}</TabsTrigger>
                <TabsTrigger value="details">
                  {t('pets:tabs.details', { defaultValue: 'Details' })}
                </TabsTrigger>
                <TabsTrigger value="status">{t('pets:tabs.status')}</TabsTrigger>
              </TabsList>

              <TabsContent value="general" className="space-y-4">
                <PetPhoto
                  pet={pet}
                  onPhotoUpdate={(updatedPet: Pet) => {
                    onPetUpdate(updatedPet)
                  }}
                  showUploadControls={true}
                  className="h-32 w-32 object-cover rounded-full border mx-auto cursor-pointer"
                  onClick={pet.photos && pet.photos.length > 0 ? onAvatarClick : undefined}
                />

                <FormField
                  id="name"
                  label={t('pets:form.nameLabel')}
                  value={formData.name}
                  onChange={updateField('name')}
                  error={errors.name}
                  placeholder={t('pets:form.namePlaceholder')}
                />

                <div className="space-y-2">
                  <Label htmlFor="birthday_precision">{t('pets:form.birthdayPrecision')}</Label>
                  <Select
                    value={formData.birthday_precision}
                    onValueChange={(value) => {
                      updateField('birthday_precision')(value)
                    }}
                  >
                    <SelectTrigger id="birthday_precision">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unknown">
                        {t('pets:form.birthdayPrecisionOptions.unknown')}
                      </SelectItem>
                      <SelectItem value="year">
                        {t('pets:form.birthdayPrecisionOptions.year')}
                      </SelectItem>
                      <SelectItem value="month">
                        {t('pets:form.birthdayPrecisionOptions.month')}
                      </SelectItem>
                      <SelectItem value="day">
                        {t('pets:form.birthdayPrecisionOptions.day')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.birthday_precision && (
                    <p className="text-xs text-destructive mt-1">{errors.birthday_precision}</p>
                  )}
                </div>

                {formData.birthday_precision === 'day' && (
                  <div className="space-y-2">
                    <Label htmlFor="birthday" className={errors.birthday ? 'text-destructive' : ''}>
                      {t('pets:form.birthday')}
                    </Label>
                    <YearMonthDatePicker
                      id="birthday"
                      value={formData.birthday}
                      onChange={updateField('birthday')}
                      error={errors.birthday}
                      placeholder={t('pets:form.birthdayPlaceholder')}
                    />
                    {errors.birthday && (
                      <p className="text-sm font-medium text-destructive">{errors.birthday}</p>
                    )}
                  </div>
                )}
                {formData.birthday_precision === 'month' && (
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      id="birthday_year"
                      label={t('pets:form.birthYear')}
                      type="number"
                      value={formData.birthday_year}
                      onChange={updateField('birthday_year')}
                      error={errors.birthday_year}
                      placeholder="YYYY"
                    />
                    <FormField
                      id="birthday_month"
                      label={t('pets:form.birthMonth')}
                      type="number"
                      value={formData.birthday_month}
                      onChange={updateField('birthday_month')}
                      error={errors.birthday_month}
                      placeholder="MM"
                    />
                  </div>
                )}
                {formData.birthday_precision === 'year' && (
                  <FormField
                    id="birthday_year"
                    label={t('pets:form.birthYear')}
                    type="number"
                    value={formData.birthday_year}
                    onChange={updateField('birthday_year')}
                    error={errors.birthday_year}
                    placeholder="YYYY"
                  />
                )}

                <FormField
                  id="description"
                  label={t('pets:form.description')}
                  type="textarea"
                  value={formData.description}
                  onChange={updateField('description')}
                  error={errors.description}
                  placeholder={t('pets:form.descriptionPlaceholder')}
                />
              </TabsContent>

              <TabsContent value="details" className="space-y-4">
                <PetTypeSelect
                  petTypes={petTypes}
                  loading={loadingPetTypes}
                  value={formData.pet_type_id ?? ''}
                  onChange={(id) => {
                    updateField('pet_type_id')(id)
                  }}
                  error={errors.pet_type_id}
                />

                <CategorySelect
                  petTypeId={formData.pet_type_id}
                  selectedCategories={formData.categories}
                  onChange={updateCategories}
                />

                <Separator />

                <div className="space-y-2">
                  <Label htmlFor="sex">{t('pets:form.sex')}</Label>
                  <Select
                    value={formData.sex}
                    onValueChange={(value) => {
                      updateField('sex')(value)
                    }}
                  >
                    <SelectTrigger id="sex">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="not_specified">
                        {t('pets:form.sexOptions.not_specified')}
                      </SelectItem>
                      <SelectItem value="male">{t('pets:form.sexOptions.male')}</SelectItem>
                      <SelectItem value="female">{t('pets:form.sexOptions.female')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Separator />

                <div className="space-y-2">
                  <Label htmlFor="country" className={errors.country ? 'text-destructive' : ''}>
                    {t('pets:form.country')}
                  </Label>
                  <CountrySelect
                    value={formData.country}
                    onValueChange={(value) => {
                      updateField('country')(value)
                    }}
                    showPhonePrefix={false}
                  />
                  {errors.country && (
                    <p className="text-sm font-medium text-destructive">{errors.country}</p>
                  )}
                </div>

                <CitySelect
                  country={formData.country || null}
                  value={formData.city_selected ?? null}
                  onChange={updateCity}
                  disabled={false}
                  error={errors.city}
                />

                <FormField
                  id="address"
                  label={t('pets:form.address')}
                  value={formData.address}
                  onChange={updateField('address')}
                  error={errors.address}
                  placeholder={t('pets:form.addressPlaceholder')}
                />
              </TabsContent>

              <TabsContent value="status" className="space-y-4">
                <PetStatusControls
                  currentStatus={currentStatus || 'active'}
                  newStatus={newStatus || 'active'}
                  setNewStatus={setNewStatus}
                  onUpdateStatus={() => {
                    void handleUpdateStatusClick()
                  }}
                  isUpdating={isUpdatingStatus}
                />

                <PetDangerZone
                  isDeleting={isDeleting}
                  onDelete={() => {
                    void handleDeletePetClick()
                  }}
                />
              </TabsContent>
            </Tabs>

            {activeTab !== 'status' && (
              <>
                {error && <p className="text-destructive text-sm">{error}</p>}
                <div className="flex gap-3 pt-2">
                  <Button type="submit" disabled={isSubmitting || loadingPetTypes}>
                    {isSubmitting ? t('pets:messages.updating') : t('pets:updatePet')}
                  </Button>
                  <Button type="button" variant="outline" onClick={onDone} disabled={isSubmitting}>
                    {t('common:actions.cancel')}
                  </Button>
                </div>
              </>
            )}
          </form>
        )}
      </CardContent>
    </Card>
  )
}

// Helper component to fetch vaccination status for a pet
function PetVaccinationStatusBadge({ petId, onClick }: { petId: number; onClick?: () => void }) {
  const { items, loading } = useVaccinations(petId)

  if (loading) {
    return null
  }

  const status = calculateVaccinationStatus(items)
  return (
    <a
      href="#vaccinations"
      onClick={(event) => {
        if (!onClick) return
        event.preventDefault()
        onClick()
      }}
      className="inline-flex min-h-11 items-center rounded-md focus-visible:outline-2 focus-visible:outline-ring"
    >
      <VaccinationStatusBadge
        status={status}
        contextual
        className="h-auto min-h-5 whitespace-normal text-left"
      />
    </a>
  )
}
