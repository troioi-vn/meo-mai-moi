import { isAxiosError } from 'axios'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import EmailVerificationPrompt from './EmailVerificationPrompt'
import type { LoginResponse } from '@/types/auth'
import { Eye, EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useGetSettingsPublic } from '@/api/generated/settings/settings'
import { resolveTelegramBotUsername } from '@/lib/telegram-login'
import { GoogleButton } from './GoogleButton'
import { authDestination, withDestination } from '@/lib/auth-destination'
import { TelegramLoginHandshake } from './TelegramLoginHandshake'

function loginErrorKey(error: unknown) {
  if (!isAxiosError(error)) return 'common:errors.generic'
  if (!error.response) return 'auth:login.connectionError'

  switch (error.response.status) {
    case 401:
    case 422:
      return 'auth:login.error'
    case 429:
      return 'auth:forgotPassword.tooManyAttempts'
    default:
      return 'common:errors.generic'
  }
}

interface LoginFormProps extends React.ComponentPropsWithoutRef<'div'> {
  onboarding?: string
  onExternal?: () => void
  onSignedIn?: () => void
  initialErrorMessage?: string | null
}

export function LoginForm({
  className,
  initialErrorMessage = null,
  onboarding,
  onExternal,
  onSignedIn,
  ...props
}: LoginFormProps) {
  const { t } = useTranslation(['auth', 'common'])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(initialErrorMessage)
  const [isLoading, setIsLoading] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [loginResponse, setLoginResponse] = useState<LoginResponse | null>(null)
  const { login, loadUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [shownInitialError, setShownInitialError] = useState(initialErrorMessage)
  if (initialErrorMessage !== shownInitialError) {
    setShownInitialError(initialErrorMessage)
    setError(initialErrorMessage)
  }

  const redirectPath = authDestination(location.search)
  const params = new URLSearchParams(location.search)

  const { data: publicSettings, isLoading: loadingSettings } = useGetSettingsPublic()
  const telegramConfigured = resolveTelegramBotUsername(publicSettings) !== null
  const cameFromTelegramFallback = params.get('via') === 'telegram'
  const telegramLinkExpired = params.get('expired') === 'telegram'

  const handleSubmit = async (event: React.SyntheticEvent) => {
    event.preventDefault()
    setError(null)
    setIsLoading(true)

    try {
      const response = await login({
        email,
        password,
        remember: rememberMe,
        ...(onboarding ? { onboarding } : {}),
      })

      if (onSignedIn) {
        onSignedIn()
      } else if (response.user.email_verified_at) {
        // User is verified, proceed to dashboard
        void navigate(redirectPath, { replace: true })
      } else {
        // User needs to verify email
        setLoginResponse(response)
      }
    } catch (err: unknown) {
      setError(t(loginErrorKey(err)))
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleVerificationComplete = async () => {
    // Reload user data and redirect to dashboard
    await loadUser()
    void navigate(redirectPath, { replace: true })
  }

  // Show email verification prompt if user needs to verify
  if (loginResponse && !loginResponse.user.email_verified_at) {
    return (
      <div className={cn('flex flex-col gap-6', className)} {...props}>
        <EmailVerificationPrompt
          email={email}
          message={t('auth:verifyEmail.subtitle')}
          emailSent={false}
          onVerificationComplete={() => {
            void handleVerificationComplete()
          }}
          onBackToLogin={() => {
            setLoginResponse(null)
            setEmail('')
            setPassword('')
          }}
        />
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col gap-6 w-full max-w-md', className)} {...props}>
      <Card>
        <CardHeader>
          <h1 className="text-2xl leading-none font-semibold">{t('auth:login.title')}</h1>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3">
            {error && (
              <p
                role="alert"
                data-testid="login-error-message"
                className="text-destructive text-sm"
              >
                {error}
              </p>
            )}
            {onboarding && (
              <p className="text-sm text-muted-foreground">{t('auth:onboarding.hint')}</p>
            )}
            <GoogleButton path={redirectPath} onboarding={onboarding} onExternal={onExternal} />
            {cameFromTelegramFallback && (
              <p className="text-center text-sm text-muted-foreground">
                {t(
                  telegramLinkExpired
                    ? 'auth:telegramHandshake.linkExpired'
                    : 'auth:telegramHandshake.fallbackHint'
                )}
              </p>
            )}
            <TelegramLoginHandshake
              loadingSettings={loadingSettings}
              oidc={publicSettings?.telegram_oidc_enabled && !cameFromTelegramFallback}
              configured={!onboarding && telegramConfigured}
              label={t('auth:login.telegramSignIn')}
              redirectPath={redirectPath}
            />
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              <span>{t('common:actions.or')}</span>
              <span className="h-px flex-1 bg-border" />
            </div>
          </div>
          <form
            onSubmit={(e) => {
              void handleSubmit(e)
            }}
          >
            <div className="flex flex-col gap-6">
              <div className="grid gap-2">
                <Label htmlFor="email">{t('auth:login.email')}</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="mail@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                  }}
                  required
                  autoFocus={!onboarding}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="password">{t('auth:login.password')}</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                    }}
                    required
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                    onClick={() => {
                      setShowPassword(!showPassword)
                    }}
                    disabled={isLoading}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
                <a
                  href="#"
                  className="text-sm underline-offset-4 hover:underline text-right"
                  onClick={(e) => {
                    e.preventDefault()
                    const reset = new URLSearchParams({ email })
                    if (redirectPath !== '/') reset.set('redirect', redirectPath)
                    if (onboarding) reset.set('onboarding', onboarding)
                    void navigate('/forgot-password?' + reset.toString())
                  }}
                >
                  {t('auth:login.forgotPasswordAlt')}
                </a>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="remember"
                  checked={rememberMe}
                  onCheckedChange={(checked) => {
                    setRememberMe(checked as boolean)
                  }}
                />
                <Label htmlFor="remember" className="text-sm font-normal cursor-pointer">
                  {t('auth:login.rememberMe')}
                </Label>
              </div>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? t('common:actions.loading') : t('auth:login.submit')}
              </Button>
            </div>
          </form>
          {!onboarding && (
            <div className="mt-4 text-center text-sm">
              {t('auth:login.noAccount')}{' '}
              <a
                href={withDestination('/register', redirectPath)}
                className="underline underline-offset-4"
                onClick={(e) => {
                  e.preventDefault()
                  void navigate(withDestination('/register', redirectPath))
                }}
              >
                {t('auth:login.signUp')}
              </a>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
