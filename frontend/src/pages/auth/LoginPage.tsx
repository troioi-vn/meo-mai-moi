import { use, useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { authDestination } from '@/lib/auth-destination'
import { VerifiedEmailGate } from '@/components/auth/VerifiedEmailGate'
import { TelegramLoginHandshake } from '@/components/auth/TelegramLoginHandshake'
import { TelegramOnboarding, TelegramRestart } from '@/components/auth/TelegramOnboarding'
import { LoginForm } from '@/components/auth/LoginForm'
import { AuthPageLayout } from '@/components/auth/AuthPageLayout'
import { AuthContext } from '@/contexts/AuthContext'
import { LoadingState } from '@/components/ui/LoadingState'

export default function LoginPage() {
  const { t } = useTranslation(['auth', 'common', 'settings'])
  const auth = use(AuthContext)
  const navigate = useNavigate()
  const location = useLocation()

  const errorMessage = useMemo(() => {
    const params = new URLSearchParams(location.search)
    const error = params.get('error')

    if (error === 'unknown_google') return t('auth:onboarding.unknownGoogle')

    if (error === 'email_exists') {
      return t('auth:login.errors.email_exists')
    }

    if (error === 'oauth_failed') {
      return t('auth:login.errors.oauth_failed')
    }

    if (error === 'missing_email') {
      return t('auth:login.errors.missing_email')
    }

    if (error === 'email_not_verified') {
      return t('auth:login.errors.email_not_verified')
    }

    return null
  }, [location.search, t])

  const redirectPath = authDestination(location.search)
  const params = new URLSearchParams(location.search)
  const onboarding = params.get('onboarding')
  const botChoice = params.has('telegram_choice')
  const restart = params.get('telegram_restart')

  useEffect(() => {
    if (
      restart === null &&
      !botChoice &&
      !onboarding &&
      auth &&
      !auth.isLoading &&
      auth.isAuthenticated
    ) {
      interface MaybeVerifiedUser {
        email_verified_at?: string | null
      }
      const verifiedAt = (auth.user as MaybeVerifiedUser | null)?.email_verified_at
      if (verifiedAt !== null) {
        void navigate(redirectPath, { replace: true })
      }
    }
  }, [auth, navigate, redirectPath, onboarding, botChoice, restart])

  if (!auth || auth.isLoading) {
    return <LoadingState message={t('common:actions.loading')} />
  }

  if (restart !== null) {
    return (
      <AuthPageLayout>
        <TelegramRestart
          path={redirectPath}
          allowSignIn={restart === 'conflict' || restart === 'bot'}
          message={
            restart === 'email'
              ? t('auth:onboarding.restartEmail')
              : restart === 'bot'
                ? t('auth:telegramHandshake.botFallback')
                : restart === 'conflict'
                  ? t('settings:ways.conflict')
                  : t('auth:telegramHandshake.linkExpired')
          }
        />
      </AuthPageLayout>
    )
  }

  // Never offer registration while verifying an existing-account bot choice,
  // even when the SDK fails to load or automatic sign-in was disabled.
  if (botChoice) {
    return (
      <AuthPageLayout>
        <TelegramLoginHandshake
          configured
          label={t('auth:telegramHandshake.retry')}
          redirectPath={redirectPath}
        />
      </AuthPageLayout>
    )
  }

  return (
    <AuthPageLayout>
      <div className="space-y-4">
        {onboarding ? (
          <VerifiedEmailGate>
            <TelegramOnboarding
              key={onboarding}
              token={onboarding}
              errorMessage={errorMessage}
              path={redirectPath}
            />
          </VerifiedEmailGate>
        ) : (
          <LoginForm initialErrorMessage={errorMessage} />
        )}
      </div>
    </AuthPageLayout>
  )
}
