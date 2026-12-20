import { telegramLaunch } from '@/lib/telegram-sdk'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { withDestination } from '@/lib/auth-destination'

export function GoogleButton({
  path,
  onboarding,
  onExternal,
}: {
  path: string
  onboarding?: string
  onExternal?: () => void
}) {
  const { t } = useTranslation('auth')
  const href = onboarding
    ? '/auth/google/redirect?' + new URLSearchParams({ onboarding, redirect: path }).toString()
    : withDestination('/auth/google/redirect', path)
  const app = window.Telegram?.WebApp
  const label = t('login.googleSignIn')
  return (
    <Button asChild variant="outline" className="w-full" data-testid="google-login-button">
      {telegramLaunch || app?.initData.trim() ? (
        <button
          type="button"
          disabled={!app?.openLink}
          onClick={() => {
            app?.openLink?.(new URL(href, window.location.origin).href)
            onExternal?.()
          }}
        >
          {label}
        </button>
      ) : (
        <a href={href}>{label}</a>
      )}
    </Button>
  )
}
