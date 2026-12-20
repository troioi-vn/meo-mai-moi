import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { postAuthTelegramOnboarding } from '@/api/generated/authentication/authentication'
import type { PostAuthTelegramOnboardingBodyAction } from '@/api/generated/model'
import { csrf } from '@/api/axios'
import { useAuth } from '@/hooks/use-auth'
import { safeDestination, withDestination } from '@/lib/auth-destination'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { LoadingState } from '@/components/ui/LoadingState'
import { LoginForm } from './LoginForm'
import { TelegramLoginHandshake } from './TelegramLoginHandshake'

export function TelegramRestart({
  path,
  message,
  allowSignIn = false,
}: {
  path: string
  message: string
  allowSignIn?: boolean
}) {
  const { t } = useTranslation('auth')
  return (
    <Card>
      <CardContent className="space-y-4 text-center">
        <p role="alert">{message}</p>
        <TelegramLoginHandshake
          configured
          label={t('telegramHandshake.retry')}
          redirectPath={path}
        />
        {allowSignIn && (
          <Button asChild variant="link">
            <Link replace to={withDestination('/login', path)}>
              {t('forgotPassword.backToLogin')}
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

export function TelegramOnboarding({
  token,
  errorMessage,
  path,
}: {
  token: string
  errorMessage: string | null
  path: string
}) {
  const { t } = useTranslation(['auth', 'common'])
  const { user, loadUser } = useAuth()
  const navigate = useNavigate()
  const [external, setExternal] = useState(false)
  const [finished, setFinished] = useState(false)
  const status = useQuery({
    enabled: !finished,
    queryKey: ['telegram-onboarding', token, user?.id],
    queryFn: async () => {
      await csrf()
      return postAuthTelegramOnboarding({ token, action: 'status' })
    },
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const flow = status.data
  const leave = (destination: string) => {
    void navigate(user ? destination : withDestination('/login', destination), { replace: true })
  }
  const action = useMutation({
    mutationFn: (operation: PostAuthTelegramOnboardingBodyAction) =>
      postAuthTelegramOnboarding({ token, action: operation, account_id: flow?.account_id }),
    onSuccess: async (result) => {
      const destination = safeDestination(result.redirect)
      if (result.step === 'cancelled') {
        leave(destination)
      } else if (result.step === 'created' || result.step === 'linked') {
        // The action consumed the request. Don't fetch it under the new user ID.
        setFinished(true)
        await loadUser()
        void navigate(destination, { replace: true })
      } else if (result.step === 'existing' && flow?.step === 'choice') {
        await status.refetch()
      }
    },
  })
  const { mutate, isPending } = action
  useEffect(() => {
    if (!external || isPending || user) return
    const resume = () => {
      if (document.visibilityState === 'visible') mutate('resume')
    }
    document.addEventListener('visibilitychange', resume)
    return () => {
      document.removeEventListener('visibilitychange', resume)
    }
  }, [external, isPending, mutate, user])

  const error = status.error ?? action.error
  if (error) {
    return (
      <TelegramRestart
        path={safeDestination(flow?.redirect ?? path)}
        message={
          isAxiosError<{ message: string }>(error) && error.response?.status === 409
            ? error.response.data.message
            : t('auth:telegramHandshake.error')
        }
      />
    )
  }
  if (!flow) return <LoadingState message={t('common:actions.loading')} />
  const cancel = (
    <Button
      variant="ghost"
      className="h-auto min-h-11 w-full whitespace-normal py-2"
      disabled={isPending}
      onClick={() => {
        mutate('cancel')
      }}
    >
      {t('common:actions.cancel')}
    </Button>
  )
  if (flow.step === 'existing') {
    return (
      <>
        {external && (
          <Card>
            <CardContent className="space-y-3">
              <p>{t('auth:onboarding.browser')}</p>
              <Button
                className="h-auto min-h-11 w-full whitespace-normal py-2"
                disabled={isPending}
                onClick={() => {
                  mutate('resume')
                }}
              >
                {t('common:actions.continue')}
              </Button>
            </CardContent>
          </Card>
        )}
        <LoginForm
          onboarding={token}
          initialErrorMessage={errorMessage}
          onExternal={() => {
            setExternal(true)
          }}
          onSignedIn={() => {
            setExternal(false)
          }}
        />
        {cancel}
      </>
    )
  }
  return (
    <Card>
      <CardContent className="space-y-4 text-center">
        {flow.step === 'choice' ? (
          <>
            <h1 className="text-2xl font-semibold text-balance">{t('auth:onboarding.question')}</h1>
            <Button
              className="h-auto min-h-11 w-full whitespace-normal py-2"
              disabled={isPending}
              onClick={() => {
                mutate('existing')
              }}
            >
              {t('auth:onboarding.existing')}
            </Button>
            <Button
              className="h-auto min-h-11 w-full whitespace-normal py-2"
              variant="outline"
              disabled={isPending}
              onClick={() => {
                mutate('create')
              }}
            >
              {t('auth:onboarding.create')}
            </Button>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-semibold text-balance">{t('auth:onboarding.confirm')}</h1>
            <dl className="space-y-3 rounded-lg bg-muted p-4 text-left wrap-anywhere">
              <div>
                <dt className="text-sm text-muted-foreground">Telegram</dt>
                <dd>{flow.telegram}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Meo Mai Moi</dt>
                <dd>{flow.account}</dd>
              </div>
            </dl>
            <Button
              className="h-auto min-h-11 w-full whitespace-normal py-2"
              disabled={isPending}
              onClick={() => {
                mutate('confirm')
              }}
            >
              {t('auth:onboarding.connect')}
            </Button>
          </>
        )}
        {cancel}
      </CardContent>
    </Card>
  )
}
