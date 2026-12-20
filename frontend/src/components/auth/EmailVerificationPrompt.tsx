import { useEffect, useState } from 'react'
import { readStoredResendState } from '@/lib/email-resend-storage'
import { useInputsChanged } from '@/hooks/use-inputs-changed'
import { currentDestination, withDestination } from '@/lib/auth-destination'
import { useNavigate, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Mail, CheckCircle, AlertCircle } from 'lucide-react'
import { api } from '@/api/axios'
import { AxiosError } from 'axios'
import { useAuth } from '@/hooks/use-auth'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { useTranslation, Trans } from 'react-i18next'

interface EmailVerificationPromptProps {
  email: string
  message: string
  emailSent: boolean
  onVerificationComplete?: () => void
  onUseAnotherEmail?: () => void
}

interface ResendResponse {
  message: string
  email_sent: boolean
}

export default function EmailVerificationPrompt({
  email,
  message,
  emailSent,
  onVerificationComplete,
  onUseAnotherEmail,
}: EmailVerificationPromptProps) {
  const { t } = useTranslation(['auth', 'common'])
  const [isResending, setIsResending] = useState(false)
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [resendError, setResendError] = useState<string | null>(null)
  const [lastResendSuccess, setLastResendSuccess] = useState(emailSent)
  const navigate = useNavigate()
  const location = useLocation()
  const { logout } = useAuth()
  const onboarding =
    location.pathname === '/login' && new URLSearchParams(location.search).has('onboarding')

  const RESEND_COOLDOWN_SEC = 60
  const RESEND_MAX_ATTEMPTS = 3
  const storageKey = `emailResend:${email}`
  const [resendAttempts, setResendAttempts] = useState(0)
  const [cooldownRemaining, setCooldownRemaining] = useState(0)

  const [isResendDialogOpen, setIsResendDialogOpen] = useState(false)

  // Reference onVerificationComplete to avoid unused var warnings after removing the manual check button
  useEffect(() => {
    // noop: the backend redirect flow will invoke parent handlers as needed
  }, [onVerificationComplete])

  const handleResendEmail = async () => {
    if (resendAttempts >= RESEND_MAX_ATTEMPTS) {
      setResendError(t('auth:verifyEmail.maxAttemptsReached'))
      setLastResendSuccess(false)
      return
    }
    if (cooldownRemaining > 0) {
      setResendError(t('auth:verifyEmail.cooldownMessage', { count: cooldownRemaining }))
      setLastResendSuccess(false)
      return
    }
    setIsResending(true)
    setResendMessage(null)
    setResendError(null)

    try {
      const data = await api.post<ResendResponse>('/email/verification-notification', {
        redirect: currentDestination(location),
      })
      setResendMessage(data.message)
      setLastResendSuccess(data.email_sent)
    } catch (error) {
      if (error instanceof AxiosError) {
        const maybeMessage = (error.response?.data as unknown as { message?: unknown } | undefined)
          ?.message
        const messageString =
          typeof maybeMessage === 'string' ? maybeMessage : t('auth:verifyEmail.errorResend')
        setResendError(messageString)
      } else {
        setResendError(t('auth:verifyEmail.errorResend'))
      }
      setLastResendSuccess(false)
    } finally {
      setIsResending(false)
      // Start cooldown and increment attempts regardless of success to prevent spamming
      const nextAttempts = resendAttempts + 1
      setResendAttempts(nextAttempts)
      const until = Date.now() + RESEND_COOLDOWN_SEC * 1000
      setCooldownRemaining(RESEND_COOLDOWN_SEC)
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ attempts: nextAttempts, cooldownUntil: until })
        )
      } catch {
        /* ignore */
      }
    }
  }

  const handleUseAnotherEmail = async () => {
    const destination = currentDestination(location)
    onUseAnotherEmail?.()

    try {
      await logout()
    } finally {
      if (onboarding) {
        const params = new URLSearchParams({ telegram_restart: 'email', redirect: destination })
        void navigate('/login?' + params.toString(), { replace: true })
      } else {
        void navigate(withDestination('/register', destination))
      }
    }
  }

  // Resume the resend counter and cooldown saved for this email, on mount and whenever
  // the email changes. Done during render so the stale values never paint.
  const storageKeyChanged = useInputsChanged([storageKey])
  if (storageKeyChanged) {
    try {
      const stored = readStoredResendState(storageKey)
      if (stored.attempts !== undefined) setResendAttempts(stored.attempts)
      if (stored.cooldownRemaining !== undefined) setCooldownRemaining(stored.cooldownRemaining)
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (cooldownRemaining <= 0) return
    const id = setInterval(() => {
      setCooldownRemaining((prev) => {
        if (prev <= 1) {
          // Clear cooldown in storage when timer ends
          try {
            const raw = localStorage.getItem(storageKey)
            const parsed = raw
              ? (JSON.parse(raw) as { attempts?: number; cooldownUntil?: number })
              : {}
            localStorage.setItem(
              storageKey,
              JSON.stringify({ attempts: parsed.attempts ?? resendAttempts, cooldownUntil: null })
            )
          } catch {
            /* ignore */
          }
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => {
      clearInterval(id)
    }
  }, [cooldownRemaining, resendAttempts, storageKey])

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader className="text-center">
        <div className="flex justify-center mb-4">
          <Mail className="h-12 w-12 text-primary" />
        </div>
        <h2 className="text-2xl font-bold">{t('auth:verifyEmail.title')}</h2>
        <CardDescription>
          <Trans
            i18nKey="auth:verifyEmail.enteredEmail"
            values={{ email }}
            components={{ 1: <strong /> }}
          />
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Main message - hide when a resend message is shown to avoid duplication */}
        {!resendMessage && (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        {/* Resend message */}
        {resendMessage && (
          <Alert
            className={
              lastResendSuccess
                ? 'border-emerald-500/50 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400'
                : 'border-amber-500/50 bg-amber-500/5 text-amber-700 dark:text-amber-400'
            }
          >
            <CheckCircle
              className={`h-4 w-4 ${lastResendSuccess ? 'text-emerald-600' : 'text-amber-600'}`}
            />
            <AlertDescription>{resendMessage}</AlertDescription>
          </Alert>
        )}

        {/* Resend error */}
        {resendError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{resendError}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-3">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="w-full">
                {t('auth:verifyEmail.useAnotherEmail')}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('auth:verifyEmail.useAnotherEmailTitle')}</AlertDialogTitle>
                <AlertDialogDescription>
                  {onboarding
                    ? t('auth:onboarding.changeEmail')
                    : t('auth:verifyEmail.useAnotherEmailDescription')}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('common:actions.cancel')}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    void handleUseAnotherEmail()
                  }}
                >
                  {t('auth:verifyEmail.useAnotherEmail')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        <div className="text-center text-sm text-muted-foreground">
          <p>
            <AlertDialog open={isResendDialogOpen} onOpenChange={setIsResendDialogOpen}>
              <Trans
                i18nKey="auth:verifyEmail.cantFindEmail"
                components={{
                  1: (
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      disabled={isResending}
                      onClick={() => {
                        setIsResendDialogOpen(true)
                      }}
                    />
                  ),
                }}
              />
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('auth:verifyEmail.resendTitle')}</AlertDialogTitle>
                  <AlertDialogDescription>
                    <Trans
                      i18nKey="auth:verifyEmail.resendDescription"
                      values={{ email }}
                      components={{ 1: <strong /> }}
                    />
                    {resendAttempts >= RESEND_MAX_ATTEMPTS && (
                      <>
                        <br />
                        <span className="text-destructive font-medium">
                          {t('auth:verifyEmail.maxAttemptsReached')}
                        </span>
                      </>
                    )}
                    {resendAttempts < RESEND_MAX_ATTEMPTS && cooldownRemaining > 0 && (
                      <>
                        <br />
                        <span className="text-amber-600 font-medium">
                          {t('auth:verifyEmail.cooldownMessage', { count: cooldownRemaining })}
                        </span>
                      </>
                    )}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('common:actions.cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      void handleResendEmail()
                      setIsResendDialogOpen(false)
                    }}
                    disabled={cooldownRemaining > 0 || resendAttempts >= RESEND_MAX_ATTEMPTS}
                  >
                    {resendAttempts >= RESEND_MAX_ATTEMPTS
                      ? t('auth:verifyEmail.limitReachedButton')
                      : cooldownRemaining > 0
                        ? t('auth:verifyEmail.resendInButton', { count: cooldownRemaining })
                        : t('auth:verifyEmail.resendButton')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
