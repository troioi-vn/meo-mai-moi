import { isAxiosError } from 'axios'
import { useQueryClient } from '@tanstack/react-query'
import { useState, useEffect } from 'react'
import { BotMessageSquare, Loader2, Unlink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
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
import {
  getGetTelegramStatusQueryKey,
  useDeleteTelegramDisconnect,
  useGetTelegramStatus,
  usePostTelegramLinkMiniapp,
  usePostTelegramLinkToken,
  usePostTelegramTestNotification,
} from '@/api/generated/telegram/telegram'
import { useAuth } from '@/hooks/use-auth'
import { toast } from '@/lib/i18n-toast'

interface TelegramWebAppSdk {
  initData: string
  openTelegramLink?: (url: string) => void
}

export function TelegramNotificationsCard() {
  const { t } = useTranslation('settings')
  const { user } = useAuth()
  const isAdmin = Boolean(user?.can_access_admin)
  const [error, setError] = useState<string | null>(null)
  const [disconnectDialogOpen, setDisconnectDialogOpen] = useState(false)
  const queryClient = useQueryClient()
  const refreshStatus = () =>
    queryClient.invalidateQueries({ queryKey: getGetTelegramStatusQueryKey() })
  const linkMiniApp = usePostTelegramLinkMiniapp({ mutation: { onSettled: refreshStatus } })
  const disconnect = useDeleteTelegramDisconnect({ mutation: { onSettled: refreshStatus } })
  const {
    mutateAsync: getBotLink,
    isPending: requestingLink,
    isSuccess: waitingForBot,
    reset: stopWaiting,
  } = usePostTelegramLinkToken()
  const {
    data: status,
    isPending,
    refetch,
  } = useGetTelegramStatus({
    query: {
      queryKey: [...getGetTelegramStatusQueryKey(), user?.id],
      refetchOnWindowFocus: 'always',
      refetchInterval: (query) => (waitingForBot && !query.state.data?.is_connected ? 3000 : false),
    },
  })
  const busy =
    requestingLink ||
    linkMiniApp.isPending ||
    disconnect.isPending ||
    (waitingForBot && !status?.is_connected)

  useEffect(() => {
    if (!waitingForBot) return
    if (status?.is_connected) {
      stopWaiting()
      return
    }
    const timeout = window.setTimeout(stopWaiting, 300_000)
    return () => {
      window.clearTimeout(timeout)
    }
  }, [waitingForBot, status?.is_connected, stopWaiting])

  const handleConnect = async () => {
    setError(null)
    try {
      const telegramWebApp = window.Telegram?.WebApp as TelegramWebAppSdk | undefined
      const initData = telegramWebApp?.initData.trim() ?? ''
      if (initData) {
        await linkMiniApp.mutateAsync({ data: { init_data: initData } })
        return
      }

      const { link_url } = await getBotLink()
      if (telegramWebApp?.openTelegramLink) {
        telegramWebApp.openTelegramLink(link_url)
      } else {
        window.open(link_url, '_blank', 'noopener')
      }
    } catch (error) {
      stopWaiting()
      setError(
        isAxiosError<{ message: string }>(error) && error.response?.status === 409
          ? error.response.data.message
          : t('notifications.telegram.failed')
      )
    }
  }

  const handleDisconnect = () => {
    setError(null)
    disconnect.mutate(undefined, {
      onSuccess: () => {
        setDisconnectDialogOpen(false)
      },
      onError: (error: unknown) => {
        if (!isAxiosError(error) || error.response?.status !== 409) {
          setError(t('notifications.telegram.failed'))
        }
      },
    })
  }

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

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {isPending && (
          <Button size="sm" variant="outline" disabled>
            <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
            {t('notifications.telegram.status.checking')}
          </Button>
        )}

        {status && !status.is_connected && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void handleConnect()
            }}
            disabled={busy}
          >
            {busy && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
            {busy
              ? t('notifications.telegram.status.connecting')
              : t('notifications.telegram.actions.connect')}
          </Button>
        )}

        {status?.is_connected && (
          <>
            <span className="text-sm text-green-600 dark:text-green-400">
              {t('notifications.telegram.status.connected')}
            </span>
            {status.can_disconnect ? (
              <AlertDialog open={disconnectDialogOpen} onOpenChange={setDisconnectDialogOpen}>
                <AlertDialogTrigger asChild>
                  <Button size="sm" variant="ghost" disabled={busy} className="text-destructive">
                    {busy ? (
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Unlink className="mr-2 h-3.5 w-3.5" />
                    )}
                    {t('notifications.telegram.actions.disconnect')}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      {t('notifications.telegram.disconnectConfirm.title')}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {t('notifications.telegram.disconnectConfirm.description')}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t('common:actions.cancel')}</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDisconnect} disabled={busy}>
                      {t('notifications.telegram.disconnectConfirm.confirm')}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t('notifications.telegram.lastMethod')}
              </p>
            )}

            {isAdmin && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  sendTest()
                }}
                disabled={testing || busy}
              >
                {testing && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                {t('notifications.telegram.actions.test')}
              </Button>
            )}
          </>
        )}

        {status && !status.is_connected && isAdmin && (
          <Button size="sm" variant="outline" disabled>
            {t('notifications.telegram.actions.test')}
          </Button>
        )}

        {!status && !isPending && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void refetch()
            }}
          >
            {t('notifications.telegram.actions.connect')}
          </Button>
        )}
      </div>
    </div>
  )
}
