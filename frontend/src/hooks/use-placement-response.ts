import { useEffect, useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getGetHelperProfilesQueryKey } from '@/api/generated/helper-profiles/helper-profiles'
import { postPlacementRequestsIdResponses } from '@/api/generated/placement-request-responses/placement-request-responses'
import { useDirtyFormState } from '@/hooks/use-app-update'
import { usePendingResponseIntent } from '@/hooks/use-pending-response-intent'
import { trackListingAction } from '@/lib/adoption-analytics'
import { toast } from '@/lib/i18n-toast'
import type { PlacementRequestDetail } from '@/types/placement'

interface PlacementResponseOptions {
  request: PlacementRequestDetail | null
  isAuthenticated: boolean
  defaultProfileId: number | undefined
  refreshRequest: () => void
  chatWithListingCreator: (listingCreatorId: number, requestId: number) => Promise<void>
}

export interface PlacementResponseDraft {
  profileId: string
  message: string
}

type ResponseSubmission = { requestId: number } & (
  | { kind: 'quick'; listingCreatorId: PlacementRequestDetail['user_id']; petName: string }
  | { kind: 'profile'; profileId: number; message: string }
)

function quickSubmission(request: PlacementRequestDetail): ResponseSubmission {
  return {
    kind: 'quick',
    requestId: request.id,
    listingCreatorId: request.user_id,
    petName: request.pet.name,
  }
}

interface ResponseValidationError {
  message?: string
  errors?: Record<string, string[]>
}

export function usePlacementResponse({
  request,
  isAuthenticated,
  defaultProfileId,
  refreshRequest,
  chatWithListingCreator,
}: PlacementResponseOptions) {
  const { t } = useTranslation('common')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const { read: readIntent, save: saveIntent, clear: clearIntent } = usePendingResponseIntent()
  const responseForm = useForm<PlacementResponseDraft>({
    defaultValues: { profileId: '', message: '' },
  })
  const { control, handleSubmit, reset } = responseForm
  const [selectedProfileId, responseMessage] = useWatch({
    control,
    name: ['profileId', 'message'],
  })
  const resumedRequestId = useRef<number | null>(null)

  useDirtyFormState(responseMessage.trim() !== '')

  const resolveProfileId = (profileId: string) =>
    profileId || (defaultProfileId === undefined ? '' : String(defaultProfileId))
  const effectiveProfileId = resolveProfileId(selectedProfileId)
  const returnPath = request ? `/requests/${String(request.id)}?resume=respond` : null
  const signInHref = returnPath ? `/login?redirect=${encodeURIComponent(returnPath)}` : '/login'

  const { mutate: submitResponse, isPending: submittingResponse } = useMutation({
    networkMode: 'always',
    mutationFn: (submission: ResponseSubmission) =>
      postPlacementRequestsIdResponses(
        submission.requestId,
        submission.kind === 'quick'
          ? {}
          : {
              helper_profile_id: submission.profileId,
              message: submission.message || undefined,
            }
      ),
    onSuccess: async (_result, submission) => {
      if (submission.kind === 'quick') {
        const { listingCreatorId, petName, requestId } = submission
        clearIntent()
        await queryClient.invalidateQueries({ queryKey: getGetHelperProfilesQueryKey() })

        toast.raw.success(t('placement:respondCta.sentTitle', { name: petName }), {
          action: {
            label: t('placement:respondCta.sentMessageAction'),
            onClick: () => {
              if (listingCreatorId) void chatWithListingCreator(listingCreatorId, requestId)
            },
          },
        })
      } else {
        toast.success('common:messages.success')
        reset()
      }
      refreshRequest()
    },
    onError: (error, submission) => {
      console.error('Failed to submit placement response', error)
      const response = isAxiosError<ResponseValidationError | null>(error)
        ? error.response
        : undefined
      if (response?.status === 409) {
        toast.info('common:requestDetail.warnings.alreadyResponded')
        if (submission.kind === 'quick') clearIntent()
        refreshRequest()
      } else if (submission.kind === 'profile' && response?.status === 422) {
        const details = Object.values(response.data?.errors ?? {})
          .flat()
          .join('\n')
        toast.raw.error(details || (response.data?.message ?? t('errors.validation')))
      } else {
        toast.error('common:errors.generic')
      }
    },
  })

  useEffect(() => {
    if (!request || !isAuthenticated || searchParams.get('resume') !== 'respond') return
    if (resumedRequestId.current === request.id) return

    resumedRequestId.current = request.id
    const intent = readIntent(request.id)

    const next = new URLSearchParams(searchParams)
    next.delete('resume')
    setSearchParams(next, { replace: true })

    // A sign-in redirect can send a response only after an explicit request to do so.
    if (intent && request.available_actions.can_quick_respond) {
      clearIntent()
      submitResponse(quickSubmission(request))
    }
  }, [
    request,
    isAuthenticated,
    searchParams,
    setSearchParams,
    readIntent,
    clearIntent,
    submitResponse,
  ])

  const listingId =
    request?.request_type === 'permanent' &&
    request.status === 'open' &&
    request.viewer_role === 'public'
      ? request.id
      : undefined

  useEffect(() => {
    if (listingId !== undefined) trackListingAction('adoption_listing_view', listingId)
  }, [listingId])

  const quickRespond = () => {
    if (!request) return

    if (listingId !== undefined) trackListingAction('adoption_contact_intent', listingId)
    if (!isAuthenticated) {
      saveIntent({ requestId: request.id, message: '', phone: '' })
      void navigate(signInHref)
      return
    }

    submitResponse(quickSubmission(request))
  }

  const submitProfileResponse = handleSubmit(({ profileId, message }) => {
    const submittedProfileId = resolveProfileId(profileId)
    if (!request || !submittedProfileId) return
    if (listingId !== undefined) trackListingAction('adoption_contact_intent', listingId)
    submitResponse({
      kind: 'profile',
      requestId: request.id,
      profileId: Number(submittedProfileId),
      message,
    })
  })

  const createHelperProfile = () => {
    if (returnPath) {
      void navigate(`/helper/create?redirect=${encodeURIComponent(returnPath)}`)
    }
  }

  return {
    effectiveProfileId,
    responseForm,
    submittingResponse,
    signInHref,
    quickRespond,
    submitProfileResponse,
    createHelperProfile,
  }
}
