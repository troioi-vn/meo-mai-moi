import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AuthPageLayout } from '@/components/auth/AuthPageLayout'
import RegisterForm from '@/components/auth/RegisterForm'
import EmailVerificationPrompt from '@/components/auth/EmailVerificationPrompt'
import { useAuth } from '@/hooks/use-auth'
import { useGetSettingsPublic } from '@/api/generated/settings/settings'
import { toast } from '@/lib/i18n-toast'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { LoadingState } from '@/components/ui/LoadingState'
import { GoogleButton } from '@/components/auth/GoogleButton'
import { safeDestination } from '@/lib/auth-destination'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import type { RegisterResponse } from '@/types/auth'
import { resolveTelegramBotUsername } from '@/lib/telegram-login'
import { TelegramLoginHandshake } from '@/components/auth/TelegramLoginHandshake'

export default function RegisterPage() {
  const { t } = useTranslation(['auth', 'common'])
  const navigate = useNavigate()
  const { user, loadUser, isLoading: authIsLoading } = useAuth()
  const [searchParams] = useSearchParams()

  const { data: publicSettings, isLoading: loadingSettings } = useGetSettingsPublic()
  const [registrationResponse, setRegistrationResponse] = useState<RegisterResponse | null>(null)
  const [registeredEmail, setRegisteredEmail] = useState('')

  // Prefill from query parameters (e.g., from login redirect)
  const initialEmail = searchParams.get('email') ?? undefined

  const destination = safeDestination(searchParams.get('redirect'))

  const handleRegistrationSuccess = (response: RegisterResponse, email: string) => {
    if (response.requires_verification) {
      // Stay on same page, show verification prompt
      setRegistrationResponse(response)
      setRegisteredEmail(email)
    } else {
      // User is already verified, can proceed
      toast.success('auth:register.successToast')
      void navigate(destination, { replace: true })
    }
  }

  const handleVerificationComplete = async () => {
    // Reload user data and redirect to dashboard
    await loadUser()
    toast.success('auth:verifyEmail.success')
    void navigate(destination, { replace: true })
  }

  const clearRegistrationState = () => {
    setRegistrationResponse(null)
    setRegisteredEmail('')
  }

  if (authIsLoading) {
    return <LoadingState message={t('common:actions.loading')} />
  }

  // The email may have been verified in a different browser.
  if (user?.email_verified_at) return <Navigate to={destination} replace />

  // Show email verification prompt if registration requires verification
  if (registrationResponse?.requires_verification) {
    return (
      <AuthPageLayout>
        <EmailVerificationPrompt
          email={registeredEmail}
          message={registrationResponse.message}
          emailSent={registrationResponse.email_sent}
          onVerificationComplete={() => {
            void handleVerificationComplete()
          }}
          onUseAnotherEmail={clearRegistrationState}
        />
      </AuthPageLayout>
    )
  }

  const telegramConfigured = resolveTelegramBotUsername(publicSettings) !== null

  return (
    <AuthPageLayout>
      <Card>
        <CardHeader className="space-y-2 text-center">
          <h1 className="text-2xl font-semibold text-card-foreground">
            {t('auth:register.titles.create')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('auth:register.subtitles.open')}</p>
        </CardHeader>

        <CardContent className="space-y-4">
          <GoogleButton path={destination} />
          <TelegramLoginHandshake
            loadingSettings={loadingSettings}
            oidc={publicSettings?.telegram_oidc_enabled}
            configured={telegramConfigured}
            label={t('auth:register.telegramSignUp')}
            redirectPath={destination}
          />

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            <span>{t('auth:register.orEmail')}</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <RegisterForm
            embedded
            destination={destination}
            onSuccess={handleRegistrationSuccess}
            initialEmail={initialEmail}
          />
        </CardContent>
      </Card>
    </AuthPageLayout>
  )
}
