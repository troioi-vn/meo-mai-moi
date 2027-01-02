import { useState, useCallback, useEffect, useRef } from 'react'
import { useInputsChanged } from '@/hooks/use-inputs-changed'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/format-date'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import {
  User,
  Eye,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MessageCircle,
} from 'lucide-react'
import type { PlacementRequestResponse } from '@/types/placement'
import type { HelperProfile } from '@/types/helper-profile'
import { api } from '@/api/axios'
import { toast } from '@/lib/i18n-toast'
import { useCreateChat } from '@/hooks/useMessaging'
import { cityName } from '@/lib/city-name'

interface ResponsesDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  responses: PlacementRequestResponse[]
  requestType: string
  placementRequestId: number
  onAccept: (responseId: number) => void | Promise<void>
  onReject: (responseId: number) => void | Promise<void>
  initialResponseId?: number
  openProfileOnOpen?: boolean
  showDecisionActions?: boolean
}

export function ResponsesDrawer({
  open,
  onOpenChange,
  responses,
  requestType,
  placementRequestId,
  onAccept,
  onReject,
  initialResponseId,
  openProfileOnOpen = false,
  showDecisionActions = true,
}: ResponsesDrawerProps) {
  const navigate = useNavigate()
  const { t, i18n } = useTranslation(['placement', 'common'])
  const { create: createChat, creating: creatingChat } = useCreateChat()
  const [currentIndex, setCurrentIndex] = useState(0)
  const [viewingProfile, setViewingProfile] = useState(false)
  const [loadingProfile, setLoadingProfile] = useState(false)
  const [profileData, setProfileData] = useState<HelperProfile | null>(null)
  const [actionLoading, setActionLoading] = useState<'accept' | 'reject' | null>(null)

  const currentResponse = responses[currentIndex]
  const helperProfileId = currentResponse?.helper_profile_id
  const hasMultiple = responses.length > 1

  // The profile the drawer last loaded on its own. It stays set after the load settles, so a
  // failed load is not retried in a loop; the reader can still press View profile.
  const [autoLoadRequest, setAutoLoadRequest] = useState<{ profileId: number } | null>(null)

  // Bumped whenever the drawer closes or unmounts (the cleanup runs on both), so a load
  // started in an earlier opening can neither fill this one nor toast after the drawer is gone.
  const openingRef = useRef(0)
  useEffect(
    () => () => {
      openingRef.current += 1
    },
    [open]
  )

  // A promise chain rather than async/await: the set-state-in-effect lint reads a setState
  // after `await` as synchronous when the callback is called from an effect.
  const loadProfile = useCallback((profileId: number) => {
    const opening = openingRef.current
    const stillOpen = () => opening === openingRef.current
    return api
      .get<HelperProfile>(`helper-profiles/${String(profileId)}`)
      .then(
        (res) => {
          if (!stillOpen()) return
          setProfileData(res)
          setViewingProfile(true)
        },
        (error: unknown) => {
          if (!stillOpen()) return
          console.error('Failed to load helper profile', error)
          toast.error('common:errors.generic')
        }
      )
      .finally(() => {
        if (stillOpen()) setLoadingProfile(false)
      })
  }, [])

  const handleViewProfile = useCallback(async () => {
    if (!helperProfileId) return
    setLoadingProfile(true)
    await loadProfile(helperProfileId)
  }, [helperProfileId, loadProfile])

  // When opening, jump to a specific response if requested.
  const jumpInputsChanged = useInputsChanged([open, initialResponseId])
  if (jumpInputsChanged && open && initialResponseId) {
    const idx = responses.findIndex((r) => r.id === initialResponseId)
    if (idx >= 0) {
      setCurrentIndex(idx)
    }
  }

  // Optionally auto-open the helper profile view when the drawer opens, once per profile
  // per opening. The loading state is set here, during render; the effect below only fetches.
  if (!open && (autoLoadRequest != null || loadingProfile)) {
    setAutoLoadRequest(null)
    setLoadingProfile(false)
  }
  if (
    open &&
    openProfileOnOpen &&
    helperProfileId &&
    autoLoadRequest?.profileId !== helperProfileId &&
    !viewingProfile &&
    !loadingProfile &&
    !profileData
  ) {
    setLoadingProfile(true)
    setAutoLoadRequest({ profileId: helperProfileId })
  }

  useEffect(() => {
    if (autoLoadRequest == null) return
    void loadProfile(autoLoadRequest.profileId)
  }, [autoLoadRequest, loadProfile])

  const goToPrevious = () => {
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : responses.length - 1))
    setViewingProfile(false)
    setProfileData(null)
  }

  const goToNext = () => {
    setCurrentIndex((prev) => (prev < responses.length - 1 ? prev + 1 : 0))
    setViewingProfile(false)
    setProfileData(null)
  }

  const handleChatWithHelper = useCallback(async () => {
    const helperUserId = currentResponse?.helper_profile?.user?.id
    if (!helperUserId) {
      toast.error('common:errors.generic')
      return
    }
    const chat = await createChat(helperUserId, 'PlacementRequest', placementRequestId)
    if (chat) {
      onOpenChange(false)
      void navigate(`/messages/${String(chat.id)}`)
    }
  }, [
    currentResponse?.helper_profile?.user?.id,
    placementRequestId,
    createChat,
    navigate,
    onOpenChange,
  ])

  const handleAccept = async () => {
    if (!currentResponse) return
    setActionLoading('accept')
    try {
      await onAccept(currentResponse.id)
      // If there are more responses, move to next; otherwise close
      if (responses.length === 1) {
        onOpenChange(false)
      } else if (currentIndex >= responses.length - 1) {
        setCurrentIndex(0)
      }
      setViewingProfile(false)
      setProfileData(null)
    } finally {
      setActionLoading(null)
    }
  }

  const handleReject = async () => {
    if (!currentResponse) return
    setActionLoading('reject')
    try {
      await onReject(currentResponse.id)
      // If there are more responses, stay at current or adjust index
      if (responses.length === 1) {
        onOpenChange(false)
      } else if (currentIndex >= responses.length - 1) {
        setCurrentIndex(Math.max(0, responses.length - 2))
      }
      setViewingProfile(false)
      setProfileData(null)
    } finally {
      setActionLoading(null)
    }
  }

  // Reset state when drawer closes
  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      openingRef.current += 1
      setCurrentIndex(0)
      setViewingProfile(false)
      setProfileData(null)
    }
    onOpenChange(newOpen)
  }

  if (!currentResponse) return null

  return (
    <Drawer open={open} onOpenChange={handleOpenChange}>
      <DrawerContent className="max-h-[85vh]">
        <DrawerHeader className="border-b">
          <div className="flex items-center justify-between">
            <div />
            <Badge variant="secondary">{t(`placement:requestTypes.${requestType}`)}</Badge>
          </div>
          <DrawerTitle>
            {viewingProfile
              ? t('placement:responsesDrawer.helperProfile')
              : t('placement:responsesDrawer.title')}
          </DrawerTitle>
          <DrawerDescription>
            {viewingProfile
              ? t('placement:responsesDrawer.viewingProfile', {
                  name: profileData?.user?.name ?? t('placement:responsesDrawer.unknownHelper'),
                })
              : t('placement:responsesDrawer.responses', { count: responses.length })}
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex-1 overflow-auto p-4">
          {viewingProfile && profileData ? (
            // Profile view
            <div className="space-y-4">
              {/* Response message from helper */}
              {currentResponse.message && (
                <div className="rounded-lg border p-3 bg-muted/50">
                  <p className="font-semibold mb-2 text-sm">
                    {t('placement:responsesDrawer.messageFromHelper')}
                  </p>
                  <p className="text-sm whitespace-pre-line">{currentResponse.message}</p>
                </div>
              )}

              {/* Profile details */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <p>
                    <span className="text-muted-foreground">
                      {t('placement:responsesDrawer.labels.name')}
                    </span>{' '}
                    {profileData.user?.name ?? t('common:notAvailable')}
                  </p>
                  <p>
                    <span className="text-muted-foreground">
                      {t('placement:responsesDrawer.labels.email')}
                    </span>{' '}
                    {profileData.user?.email ?? t('common:notAvailable')}
                  </p>
                  <p>
                    <span className="text-muted-foreground">
                      {t('placement:responsesDrawer.labels.phone')}
                    </span>{' '}
                    {profileData.phone_number ?? profileData.phone ?? t('common:notAvailable')}
                  </p>
                  <p>
                    <span className="text-muted-foreground">
                      {t('placement:responsesDrawer.labels.location')}
                    </span>{' '}
                    {[cityName(profileData.city), profileData.state, profileData.country]
                      .filter(Boolean)
                      .join(', ') || t('common:notAvailable')}
                  </p>
                  <p>
                    <span className="text-muted-foreground">
                      {t('placement:responsesDrawer.labels.hasPets')}
                    </span>{' '}
                    {profileData.has_pets ? t('common:yes') : t('common:no')}
                  </p>
                  <p>
                    <span className="text-muted-foreground">
                      {t('placement:responsesDrawer.labels.hasChildren')}
                    </span>{' '}
                    {profileData.has_children ? t('common:yes') : t('common:no')}
                  </p>
                </div>

                {profileData.experience && (
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">
                      {t('placement:responsesDrawer.labels.experience')}
                    </p>
                    <p className="text-sm whitespace-pre-line">{profileData.experience}</p>
                  </div>
                )}

                {profileData.about && (
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">
                      {t('placement:responsesDrawer.labels.about')}
                    </p>
                    <p className="text-sm whitespace-pre-line">{profileData.about}</p>
                  </div>
                )}

                {Array.isArray(profileData.photos) && profileData.photos.length > 0 && (
                  <div>
                    <p className="text-sm text-muted-foreground mb-2">
                      {t('placement:responsesDrawer.labels.photos')}
                    </p>
                    <Carousel className="w-full">
                      <CarouselContent>
                        {profileData.photos.map((ph) => {
                          const photo = ph as { id?: number; path?: string; url?: string }
                          const key = photo.id ? String(photo.id) : (photo.path ?? '')
                          const src = photo.url ?? (photo.path ? `/storage/${photo.path}` : '')
                          return (
                            <CarouselItem key={key}>
                              <div className="aspect-video rounded-lg overflow-hidden border bg-muted">
                                <img
                                  src={src}
                                  alt="Helper"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            </CarouselItem>
                          )
                        })}
                      </CarouselContent>
                      {profileData.photos.length > 1 && (
                        <>
                          <CarouselPrevious className="left-2" />
                          <CarouselNext className="right-2" />
                        </>
                      )}
                    </Carousel>
                  </div>
                )}
              </div>
            </div>
          ) : (
            // Response card view
            <div className="space-y-4">
              {/* Navigation for multiple responses */}
              {hasMultiple && (
                <div className="flex items-center justify-between">
                  <Button variant="outline" size="sm" onClick={goToPrevious}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    {t('placement:responsesDrawer.navigation', {
                      current: currentIndex + 1,
                      total: responses.length,
                    })}
                  </span>
                  <Button variant="outline" size="sm" onClick={goToNext}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}

              {/* Current response card */}
              <div className="rounded-lg border p-4 bg-background space-y-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
                    <User className="h-6 w-6 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="font-semibold">
                      {currentResponse.helper_profile?.user?.name ??
                        t('placement:responsesDrawer.unknownHelper')}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {[currentResponse.helper_profile?.city, currentResponse.helper_profile?.state]
                        .filter(Boolean)
                        .join(', ') || t('placement:responsesDrawer.locationNotSpecified')}
                    </p>
                  </div>
                </div>

                {/* Response message */}
                {currentResponse.message && (
                  <div className="rounded-md bg-muted/50 p-3">
                    <p className="text-sm text-muted-foreground mb-1">
                      {t('placement:responsesDrawer.message')}
                    </p>
                    <p className="text-sm whitespace-pre-line">{currentResponse.message}</p>
                  </div>
                )}

                {/* Response timestamp */}
                <p className="text-xs text-muted-foreground">
                  {t('placement:responsesDrawer.respondedAt', {
                    date: formatDate(currentResponse.responded_at, i18n.language, 'short'),
                  })}
                </p>

                <div className="flex flex-col sm:flex-row gap-2">
                  <Button
                    variant="outline"
                    className="w-full sm:flex-1"
                    onClick={() => void handleViewProfile()}
                    disabled={loadingProfile}
                  >
                    {loadingProfile ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        {t('common:loading')}...
                      </>
                    ) : (
                      <>
                        <Eye className="h-4 w-4 mr-2" />
                        {t('placement:responsesDrawer.viewProfile')}
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full sm:flex-1"
                    onClick={() => void handleChatWithHelper()}
                    disabled={creatingChat || !currentResponse.helper_profile?.user?.id}
                  >
                    {creatingChat ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        {t('common:starting')}...
                      </>
                    ) : (
                      <>
                        <MessageCircle className="h-4 w-4 mr-2" />
                        {t('placement:responsesDrawer.chat')}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        <DrawerFooter className="border-t">
          {showDecisionActions && (
            <div className="flex flex-col sm:flex-row gap-2 w-full">
              <Button
                variant="default"
                className="w-full sm:flex-1"
                onClick={() => void handleAccept()}
                disabled={actionLoading !== null}
              >
                {actionLoading === 'accept' ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Check className="h-4 w-4 mr-2" />
                )}
                {t('placement:responsesDrawer.accept')}
              </Button>
              <Button
                variant="destructive"
                className="w-full sm:flex-1"
                onClick={() => void handleReject()}
                disabled={actionLoading !== null}
              >
                {actionLoading === 'reject' ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <X className="h-4 w-4 mr-2" />
                )}
                {t('placement:responsesDrawer.reject')}
              </Button>
            </div>
          )}
          <DrawerClose asChild>
            <Button variant="outline">{t('placement:responsesDrawer.close')}</Button>
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
