import { postSignInEmailComplete } from '@/api/generated/sign-in/sign-in'
import { useState, useEffect, useRef } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { useInputsChanged } from '@/hooks/use-inputs-changed'
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Eye, EyeOff, Loader2, CheckCircle, XCircle } from 'lucide-react'
import { AuthPageLayout } from '@/components/auth/AuthPageLayout'
import { api } from '@/api/axios'
import { toast } from '@/lib/i18n-toast'
import { useDirtyFormState } from '@/hooks/use-app-update'

interface ResetPasswordErrorResponse {
  message?: string
  errors?: Record<string, string[]>
}

export default function ResetPasswordPage() {
  const { t } = useTranslation(['auth', 'common', 'validation', 'settings'])
  const { token } = useParams<{ token: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const setup = token === 'setup'
  const secret = window.location.hash.slice(1)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false)

  const [isValidating, setIsValidating] = useState(true)
  const [isValid, setIsValid] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const redirectTimer = useRef<number | null>(null)

  useDirtyFormState(isValid && !success && (password !== '' || passwordConfirmation !== ''))

  // Read the link during render; the effect below validates the token with the server.
  const emailParam = searchParams.get('email')
  const linkProblem =
    searchParams.get('error') === 'missing_email'
      ? 'missing_email'
      : !token || !emailParam
        ? 'invalid'
        : null
  const linkChanged = useInputsChanged([token, searchParams, t, secret])
  if (linkChanged) {
    if (linkProblem === 'missing_email') {
      setError(t('auth:resetPassword.invalidTokenMessage'))
      setIsValidating(false)
    } else if (linkProblem === 'invalid') {
      setError(t('auth:resetPassword.invalidLink'))
      setIsValidating(false)
    } else if (emailParam) {
      setEmail(emailParam)
      if (setup) {
        setIsValid(/^[a-zA-Z0-9]{64}$/.test(secret))
        setIsValidating(false)
      }
    }
  }

  useEffect(() => {
    if (linkProblem !== null || !token || !emailParam) return

    if (setup) return
    // Validate the token
    const validateToken = async () => {
      try {
        await api.get(`/password/reset/${token}?email=${encodeURIComponent(emailParam)}`)
        setIsValid(true)
      } catch (error: unknown) {
        if (error instanceof Error && 'response' in error) {
          const axiosError = error as { response?: { status?: number } }
          if (axiosError.response?.status === 422) {
            setError(t('auth:resetPassword.invalidOrExpiredToken'))
          } else {
            setError(t('auth:resetPassword.validationFailed'))
          }
        } else {
          setError(t('auth:resetPassword.validationFailed'))
        }
      } finally {
        setIsValidating(false)
      }
    }

    void validateToken()
  }, [emailParam, linkProblem, token, t, setup, secret])

  const handleSubmit = async (e: React.SubmitEvent) => {
    e.preventDefault()

    if (password !== passwordConfirmation) {
      setError(t('auth:register.passwordsMustMatch'))
      return
    }

    setIsLoading(true)
    setError('')

    try {
      if (setup) {
        await postSignInEmailComplete({
          token: secret,
          email,
          password,
          password_confirmation: passwordConfirmation,
        })
        setSuccess(true)
        if (isAuthenticated) window.location.replace('/settings/account')
        return
      }
      await api.post('/password/reset', {
        token,
        email,
        password,
        password_confirmation: passwordConfirmation,
      })

      setSuccess(true)
      toast.success('auth:resetPassword.successToast')

      // Redirect to login after a short delay
      redirectTimer.current = window.setTimeout(() => {
        void navigate('/login')
      }, 2000)
    } catch (error: unknown) {
      if (error instanceof Error && 'response' in error) {
        const axiosError = error as {
          response?: { status?: number; data?: ResetPasswordErrorResponse }
        }
        if (axiosError.response?.status === 422) {
          const responseData = axiosError.response.data
          const message = responseData?.message ?? ''
          const errors = responseData?.errors

          if (message.includes('token')) {
            setError(t('auth:resetPassword.invalidOrExpiredToken'))
          } else if (errors?.password?.length) {
            setError(errors.password[0] ?? t('validation:password.weak'))
          } else if (errors?.email?.length) {
            setError(errors.email[0] ?? t('auth:resetPassword.invalidLink'))
          } else if (errors?.token?.length) {
            setError(errors.token[0] ?? t('auth:resetPassword.invalidOrExpiredToken'))
          } else {
            setError(message || t('auth:resetPassword.error'))
          }
        } else {
          setError(t('auth:resetPassword.error'))
        }
      } else {
        setError(t('auth:resetPassword.error'))
      }
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    return () => {
      if (redirectTimer.current) {
        clearTimeout(redirectTimer.current)
      }
    }
  }, [])

  if (isValidating) {
    return (
      <AuthPageLayout>
        <Card className="w-full">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-4">
              <Loader2 className="h-12 w-12 text-primary animate-spin" />
            </div>
            <h1 className="text-2xl font-semibold">{t('auth:resetPassword.validatingTitle')}</h1>
            <CardDescription>{t('auth:resetPassword.validatingDescription')}</CardDescription>
          </CardHeader>
        </Card>
      </AuthPageLayout>
    )
  }

  if (!isValid) {
    return (
      <AuthPageLayout>
        <Card>
          <CardHeader className="text-center">
            <div className="mb-4 flex justify-center">
              <XCircle className="h-12 w-12 text-destructive" />
            </div>
            <h1 className="text-2xl font-semibold">{t('auth:resetPassword.invalidLinkTitle')}</h1>
            <CardDescription>{t('auth:resetPassword.invalidToken')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Button asChild className="w-full">
                <Link to="/forgot-password">{t('auth:resetPassword.requestNewLabel')}</Link>
              </Button>
              <Button asChild variant="outline" className="w-full">
                <Link to="/login">{t('auth:forgotPassword.backToLogin')}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </AuthPageLayout>
    )
  }

  if (success && setup) {
    return (
      <AuthPageLayout>
        <Card>
          <CardHeader className="text-center">
            <h1 className="text-2xl font-semibold">{t('settings:ways.verified')}</h1>
            <CardDescription>{t('settings:ways.signInNow', { email })}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full">
              <Link replace to="/login">
                {t('auth:resetPassword.goToLogin')}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </AuthPageLayout>
    )
  }

  if (success) {
    return (
      <AuthPageLayout>
        <Card>
          <CardHeader className="text-center">
            <div className="flex justify-center mb-4">
              <CheckCircle className="h-12 w-12 text-emerald-600 dark:text-emerald-400" />
            </div>
            <h1 className="text-2xl font-semibold">{t('auth:resetPassword.successTitle')}</h1>
            <CardDescription>{t('auth:resetPassword.successDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert className="border-emerald-500/50 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400">
              <AlertDescription>{t('auth:resetPassword.successAlert')}</AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Button asChild className="w-full">
                <Link to="/login">{t('auth:resetPassword.goToLogin')}</Link>
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                {t('auth:resetPassword.redirecting', { count: 2 })}
              </p>
            </div>
          </CardContent>
        </Card>
      </AuthPageLayout>
    )
  }

  return (
    <AuthPageLayout>
      <Card>
        <CardHeader className="text-center">
          <h1 className="text-2xl font-semibold">
            {setup ? t('settings:ways.setup') : t('auth:forgotPassword.resetPasswordTitle')}
          </h1>
          <CardDescription>
            {setup
              ? t('settings:ways.setupInfo')
              : t('auth:forgotPassword.resetPasswordDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            noValidate
            onSubmit={(e) => {
              void handleSubmit(e)
            }}
            className="space-y-4"
          >
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">{t('auth:resetPassword.emailLabel')}</Label>
              <Input id="email" type="email" value={email} disabled className="bg-muted" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">{t('auth:resetPassword.password')}</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder={t('auth:resetPassword.newPasswordPlaceholder')}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                  }}
                  required
                  minLength={10}
                  disabled={isLoading}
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
              <p className="text-xs text-muted-foreground">
                {t('auth:resetPassword.passwordRequirements')}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password_confirmation">
                {t('auth:resetPassword.confirmPassword')}
              </Label>
              <div className="relative">
                <Input
                  id="password_confirmation"
                  type={showPasswordConfirmation ? 'text' : 'password'}
                  placeholder={t('auth:resetPassword.confirmPasswordPlaceholder')}
                  value={passwordConfirmation}
                  onChange={(e) => {
                    setPasswordConfirmation(e.target.value)
                  }}
                  required
                  minLength={10}
                  disabled={isLoading}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                  onClick={() => {
                    setShowPasswordConfirmation(!showPasswordConfirmation)
                  }}
                  disabled={isLoading}
                >
                  {showPasswordConfirmation ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t('auth:resetPassword.resetting')}
                </>
              ) : setup ? (
                t('settings:ways.setup')
              ) : (
                t('auth:resetPassword.submit')
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </AuthPageLayout>
  )
}
