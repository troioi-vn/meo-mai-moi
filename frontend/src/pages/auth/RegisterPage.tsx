import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AuthPageLayout } from '@/components/auth/AuthPageLayout'
import RegisterForm from '@/components/auth/RegisterForm'
import EmailVerificationPrompt from '@/components/auth/EmailVerificationPrompt'
import { useAuth } from '@/hooks/use-auth'
import { useGetSettingsPublic } from '@/api/generated/settings/settings'
import { toast } from '@/lib/i18n-toast'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { LoadingState } from '@/components/ui/LoadingState'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import type { RegisterResponse } from '@/types/auth'
import { resolveTelegramBotUsername } from '@/lib/telegram-login'
import { TelegramLoginHandshake } from '@/components/auth/TelegramLoginHandshake'

export default function RegisterPage() {
  const { t } = useTranslation(['auth', 'common'])
  const navigate = useNavigate()
  const { loadUser, isLoading: authIsLoading } = useAuth()
  const [searchParams] = useSearchParams()

  const { data: publicSettings } = useGetSettingsPublic()
  const [registrationResponse, setRegistrationResponse] = useState<RegisterResponse | null>(null)
  const [registeredEmail, setRegisteredEmail] = useState('')

  // Prefill from query parameters (e.g., from login redirect)
  const initialEmail = searchParams.get('email') ?? undefined

  const getRedirectPath = (): string => {
    const redirect = searchParams.get('redirect') ?? ''
    if (redirect.startsWith('/') && !redirect.startsWith('//') && !/^https?:/i.test(redirect)) {
      return redirect
    }
    return '/'
  }

  const handleRegistrationSuccess = (response: RegisterResponse, email: string) => {
    if (response.requires_verification) {
      // Stay on same page, show verification prompt
      setRegistrationResponse(response)
      setRegisteredEmail(email)
    } else {
      // User is already verified, can proceed
      toast.success('auth:register.successToast')
      void navigate(getRedirectPath(), { replace: true })
    }
  }

  const handleVerificationComplete = async () => {
    // Reload user data and redirect to dashboard
    await loadUser()
    toast.success('auth:verifyEmail.success')
    void navigate(getRedirectPath(), { replace: true })
  }

  const clearRegistrationState = () => {
    setRegistrationResponse(null)
    setRegisteredEmail('')
  }

  if (authIsLoading) {
    return <LoadingState message={t('common:actions.loading')} />
  }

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
          <Button asChild variant="outline" className="w-full">
            <a href="/auth/google/redirect">{t('auth:register.googleSignUp')}</a>
          </Button>
          <TelegramLoginHandshake
            configured={telegramConfigured}
            label={t('auth:register.telegramSignUp')}
            redirectPath={getRedirectPath()}
          />

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            <span>{t('auth:register.orEmail')}</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <RegisterForm
            embedded
            onSuccess={handleRegistrationSuccess}
            initialEmail={initialEmail}
          />
        </CardContent>
      </Card>
    </AuthPageLayout>
  )
}
