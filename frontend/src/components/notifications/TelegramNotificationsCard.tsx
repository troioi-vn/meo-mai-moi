import { Link } from 'react-router-dom'
import { BotMessageSquare, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  useGetTelegramStatus,
  usePostTelegramTestNotification,
} from '@/api/generated/telegram/telegram'
import { useAuth } from '@/hooks/use-auth'
import { toast } from '@/lib/i18n-toast'

export function TelegramNotificationsCard() {
  const { t } = useTranslation('settings')
  const { user } = useAuth()
  const isAdmin = Boolean(user?.can_access_admin)
  const { data: status, isPending } = useGetTelegramStatus({
    query: {
      queryKey: ['telegram-delivery', user?.id],
      refetchOnMount: 'always',
      refetchOnWindowFocus: 'always',
    },
  })

  const { mutate: sendTest, isPending: testing } = usePostTelegramTestNotification({
    mutation: {
      onSuccess: () => {
        toast.success('settings:notifications.telegram.test.success')
      },
      onError: () => {
        toast.error('settings:notifications.telegram.test.error')
      },
    },
  })

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <BotMessageSquare className="h-4 w-4 text-muted-foreground" />
          <h4 className="text-sm font-medium text-foreground">
            {t('notifications.telegram.title')}
          </h4>
        </div>
        <p className="text-sm text-muted-foreground">{t('notifications.telegram.description')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {isPending && (
          <Button size="sm" variant="outline" disabled>
            <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
            {t('notifications.telegram.status.checking')}
          </Button>
        )}

        <Button asChild variant="outline" size="sm">
          <Link to="/settings/account">{t('ways.title')}</Link>
        </Button>
        {status?.can_deliver && (
          <>
            <span className="text-sm text-green-600 dark:text-green-400">
              {t('notifications.telegram.status.connected')}
            </span>
            {isAdmin && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  sendTest()
                }}
                disabled={testing}
              >
                {testing && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                {t('notifications.telegram.actions.test')}
              </Button>
            )}
          </>
        )}

        {status?.bot_url && !status.can_deliver ? (
          <p className="text-sm text-muted-foreground">
            {t('notifications.telegram.status.signInOnly')}{' '}
            <a
              className="text-primary underline"
              href={status.bot_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('ways.bot')}
            </a>
          </p>
        ) : (
          status &&
          !status.can_deliver && (
            <span className="text-sm text-muted-foreground">{t('ways.unavailable')}</span>
          )
        )}
        {status && !status.can_deliver && isAdmin && (
          <Button size="sm" variant="outline" disabled>
            {t('notifications.telegram.actions.test')}
          </Button>
        )}
      </div>
    </div>
  )
}
