import { useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Check, Mail, Send, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import {
  deleteSignInEmail,
  deleteSignInRequest,
  getGetSignInMethodsQueryKey,
  postSignInConfirm,
  postSignInEmail,
  postSignInRequest,
  useGetSignInMethods,
} from '@/api/generated/sign-in/sign-in'
import { postTelegramLinkMiniapp } from '@/api/generated/telegram/telegram'
import type { PostSignInRequestBody, SignInMethodsResponse } from '@/api/generated/model'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { telegramLaunch } from '@/lib/telegram-sdk'
import { useAuth } from '@/hooks/use-auth'
import { ChangePasswordDialog } from './ChangePasswordDialog'
import { SetPasswordComponent } from './SetPasswordComponent'

type Provider = PostSignInRequestBody['provider']
type Method = Provider | 'password'
type Action = PostSignInRequestBody['action']
type Panel = Method | 'delete' | 'email' | 'waiting'
interface TelegramApp {
  initData: string
  openLink?: (url: string) => void
  openTelegramLink?: (url: string) => void
}

const providers = ['google', 'telegram'] as const

function ProviderLink({ provider, url }: { provider: Provider; url: string }) {
  const { t } = useTranslation('settings')
  const app = window.Telegram?.WebApp as TelegramApp | undefined
  const label = provider === 'google' ? t('ways.browser') : t('ways.bot')
  if (app?.initData.trim()) {
    const open = provider === 'google' ? app.openLink : app.openTelegramLink
    return (
      <Button disabled={!open} onClick={() => open?.call(app, url)}>
        {label}
      </Button>
    )
  }
  return (
    <Button asChild>
      <a href={url} target="_blank" rel="noopener noreferrer">
        {label}
      </a>
    </Button>
  )
}

function MethodRows({
  data,
  onChoose,
}: {
  data: SignInMethodsResponse
  onChoose: (method: Method) => void
}) {
  const { t } = useTranslation('settings')
  const { user } = useAuth()
  const rows = [
    {
      key: 'password',
      title: t('ways.password'),
      icon: <Mail />,
      connected: data.password,
      identity: data.pending_email ? t('ways.pending', { email: data.pending_email }) : data.email,
      action: data.pending_email ? t('ways.manage') : data.email ? t('ways.setup') : t('ways.add'),
    },
    {
      key: 'google',
      title: 'Google',
      icon: (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
        >
          <path d="M18 5.5a9 9 0 1 0 2.8 6.5H12" />
        </svg>
      ),
      connected: data.google_connected,
      identity: data.google,
      action: t('ways.google'),
    },
    {
      key: 'telegram',
      title: 'Telegram',
      icon: <Send />,
      connected: !!data.telegram,
      identity: data.telegram,
      action: t('notifications.telegram.actions.connect'),
    },
  ] as const
  return (
    <div className="divide-y">
      {rows.map((row) => (
        <div
          key={row.key}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 py-4 first:pt-0 last:pb-0"
        >
          <span className="text-muted-foreground [&>svg]:size-5">{row.icon}</span>
          <div className="flex-1 min-w-28">
            <h4 className="font-medium">{row.title}</h4>
            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {row.connected && (
                <>
                  <Check aria-hidden className="inline size-4 text-emerald-600" />{' '}
                  {t('ways.connected')}
                  {row.identity && ' · '}
                </>
              )}
              {row.identity ??
                (!row.connected &&
                  (row.key === 'password' ? t('profile.emailNotSet') : t('ways.none')))}
              {row.key === 'password' &&
                data.email &&
                !data.password &&
                user?.email_verified_at && <> · {t('ways.noPassword')}</>}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="ml-auto"
            disabled={row.key === 'password' && !!data.email && !user?.email_verified_at}
            onClick={() => {
              onChoose(row.key)
            }}
          >
            {row.connected ? t('ways.manage') : row.action}
          </Button>
        </div>
      ))}
    </div>
  )
}

export function WaysToSignIn({
  onDeleted,
  children,
}: {
  onDeleted: () => void
  children: ReactNode
}) {
  const { t } = useTranslation(['settings', 'common', 'auth'])
  const { user, loadUser, deleteAccount } = useAuth()
  const botFallback = new URLSearchParams(useLocation().search).get('telegram') === 'bot'
  const [panel, setPanel] = useState<Panel | null>(null)
  const [url, setUrl] = useState('')
  const form = useForm<{ email: string; password: string }>()
  const verified = !!user?.email_verified_at
  const {
    data: methods,
    refetch,
    isError,
  } = useGetSignInMethods({
    query: {
      enabled: verified,
      queryKey: [...getGetSignInMethodsQueryKey(), user?.id],
      refetchOnWindowFocus: 'always',
      refetchOnMount: 'always',
      gcTime: 0,
      refetchInterval: (q) => (q.state.data?.request && !q.state.data.request.error ? 3000 : false),
    },
  })
  // Provider management requires verification. Password changes and deletion don't.
  const data = verified ? methods : undefined
  const unverifiedPassword =
    !verified && user?.has_password && !/@telegram\.meo-mai-moi\.local$/i.test(user.email)
  const request = data?.request
  const action =
    panel === 'delete'
      ? 'delete'
      : panel === 'password'
        ? 'remove-password'
        : panel === 'google'
          ? 'remove-google'
          : 'remove-telegram'
  const names = {
    password: t('ways.password'),
    google: 'Google',
    telegram: 'Telegram',
    delete: t('security.deleteAccount.title'),
    email: t('ways.add'),
    waiting: t('ways.title'),
  }
  const buttons = {
    'remove-telegram': t('ways.removeTelegram'),
    'remove-google': t('ways.removeGoogle'),
    'remove-password': t('ways.removePassword'),
    delete: t('security.deleteAccount.submit'),
    connect: t('ways.confirm'),
  }
  const available = {
    password: data?.password ?? unverifiedPassword,
    google: data?.google_connected,
    telegram: !!data?.telegram,
  }
  const alternatives = providers.filter((p) => p !== panel && available[p])
  const passwordAllowed = available.password && panel !== 'password'
  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: async (operation: () => Promise<void>) => {
      await operation()
    },
    onSettled: async () => {
      if (verified) await refetch()
    },
  })
  function close() {
    form.reset()
    setPanel(null)
    setUrl('')
    reset()
  }
  function cancel() {
    if (isPending) return
    if (request)
      mutate(async () => {
        await deleteSignInRequest()
        close()
      })
    else close()
  }
  function start(provider: Provider, purpose: Action) {
    mutate(async () => {
      const app = window.Telegram?.WebApp as TelegramApp | undefined
      if (provider === 'telegram' && purpose === 'connect' && app?.initData.trim()) {
        await postTelegramLinkMiniapp({ init_data: app.initData })
      } else {
        const browser =
          provider === 'telegram' && purpose === 'connect' && !botFallback && !telegramLaunch
        const link = await postSignInRequest({
          provider,
          action: purpose,
          ...(browser && { browser }),
        })
        if (link.oidc) {
          window.location.assign(link.url)
          return
        }
        setUrl(link.url)
      }
      setPanel('waiting')
    })
  }
  function choose(method: Method) {
    if (method !== 'password' && !available[method]) start(method, 'connect')
    else if (method === 'password' && !data?.email) {
      form.reset({ email: data?.pending_email ?? '' })
      setPanel('email')
    } else setPanel(method)
  }
  function finish(purpose: Action, confirmation?: string, password?: string) {
    mutate(async () => {
      if (purpose === 'delete') {
        await deleteAccount(confirmation ? { confirmation } : (password ?? ''))
        onDeleted()
        return
      }
      await postSignInConfirm({ action: purpose, confirmation, password })
      close()
      await loadUser()
      toast.success(t('ways.saved'))
    })
  }
  if (data && data.account_id !== user?.id) {
    return (
      <Button variant="outline" onClick={() => void loadUser()}>
        {t('common:actions.retry')}
      </Button>
    )
  }
  const failure = isAxiosError<{ message?: string }>(error) ? error.response?.data.message : null
  const title =
    request?.action === 'connect' && !request.confirmation
      ? request.provider === 'google'
        ? t('ways.google')
        : t('notifications.telegram.actions.connect')
      : request
        ? buttons[request.action]
        : panel
          ? names[panel]
          : t('ways.title')
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            <h3>{t('ways.title')}</h3>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!verified ? (
            <div className="space-y-3">
              {unverifiedPassword && <ChangePasswordDialog />}
              <p className="text-sm text-muted-foreground">{t('ways.verifyFirst')}</p>
            </div>
          ) : data ? (
            <>
              {botFallback && !request && !data.telegram && (
                <p role="alert" className="mb-3 text-sm">
                  {t('auth:telegramHandshake.botFallback')}
                </p>
              )}
              <MethodRows data={data} onChoose={choose} />
            </>
          ) : isError ? (
            <Button onClick={() => void refetch()}>{t('common:actions.retry')}</Button>
          ) : (
            t('profile.loading')
          )}
          {!panel && !request && error && (
            <p role="alert">{failure ?? t('common:errors.generic')}</p>
          )}
        </CardContent>
      </Card>
      {children}
      <Card className="border-destructive/50 bg-destructive/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-5" />
            {t('security.deleteAccount.title')}
          </CardTitle>
          <CardDescription>{t('security.deleteAccount.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="destructive"
            disabled={!data && !unverifiedPassword}
            onClick={() => {
              setPanel('delete')
            }}
          >
            {t('security.deleteAccount.button')}
          </Button>
        </CardContent>
      </Card>
      <Dialog
        open={!!panel || !!request}
        onOpenChange={(open) => {
          if (!open) cancel()
        }}
      >
        <DialogContent
          className="max-h-[90dvh] overflow-y-auto [overflow-wrap:anywhere]"
          showCloseButton={false}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              Meo Mai Moi · {user?.name} {data?.email && ' · ' + data.email}
            </DialogDescription>
          </DialogHeader>
          <fieldset disabled={isPending} className="grid min-w-0 gap-3">
            {request ? (
              botFallback &&
              request.provider === 'telegram' &&
              request.action === 'connect' &&
              request.error === 'invalid_token' ? (
                <>
                  <p role="alert">{t('auth:telegramHandshake.botFallback')}</p>
                  <Button
                    onClick={() => {
                      start('telegram', 'connect')
                    }}
                  >
                    {t('auth:telegramHandshake.retry')}
                  </Button>
                </>
              ) : request.error ? (
                <p role="alert">
                  {request.error === 'invalid_token' ? t('ways.expired') : t('ways.conflict')}
                </p>
              ) : request.confirmation ? (
                <>
                  <p className="font-medium">
                    {names[request.provider]} · {request.identity}
                  </p>
                  {request.action === 'connect' ? (
                    <p>{t('ways.linkInfo', { name: user?.name })}</p>
                  ) : request.action === 'delete' ? (
                    <p>{t('security.deleteAccount.description')}</p>
                  ) : null}
                  <Button
                    variant={request.action === 'connect' ? 'default' : 'destructive'}
                    onClick={() => {
                      finish(request.action, request.confirmation ?? undefined)
                    }}
                  >
                    {buttons[request.action]}
                  </Button>
                </>
              ) : (
                <>
                  <p>{request.provider === 'google' ? t('ways.browserInfo') : t('ways.botInfo')}</p>
                  {url && <ProviderLink provider={request.provider} url={url} />}
                </>
              )
            ) : panel === 'waiting' ? (
              <p>{isPending ? t('notifications.telegram.status.checking') : t('ways.expired')}</p>
            ) : panel === 'email' ? (
              <>
                <p>{t('ways.emailInfo')}</p>
                <form
                  className="grid gap-3"
                  onSubmit={(e) =>
                    void form.handleSubmit(({ email }) => {
                      mutate(async () => {
                        await postSignInEmail({ email })
                        close()
                        toast.success(t('ways.sent'))
                      })
                    })(e)
                  }
                >
                  <Input
                    type="email"
                    required
                    aria-label={t('profile.email')}
                    {...form.register('email')}
                  />
                  <Button type="submit">
                    {data?.pending_email ? t('ways.resend') : t('ways.send')}
                  </Button>
                </form>
                {data?.pending_email && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      mutate(async () => {
                        await deleteSignInEmail()
                        close()
                      })
                    }}
                  >
                    {t('ways.cancelEmail')}
                  </Button>
                )}
              </>
            ) : panel === 'password' && !data?.password ? (
              <SetPasswordComponent />
            ) : panel ? (
              <>
                {panel === 'password' && <ChangePasswordDialog />}
                {panel === 'delete' ? (
                  <p>{t('security.deleteAccount.description')}</p>
                ) : !passwordAllowed && !alternatives.length ? (
                  <p>{t('ways.only')}</p>
                ) : (
                  <>
                    <p>{t('ways.removeInfo')}</p>
                    {panel === 'telegram' && <p>{t('ways.stopAlerts')}</p>}
                    {panel === 'password' && <p>{t('ways.keepContact')}</p>}
                  </>
                )}
                {alternatives.map((provider) => (
                  <Button
                    key={provider}
                    variant="outline"
                    onClick={() => {
                      start(provider, action)
                    }}
                  >
                    {t('ways.verify', { provider: names[provider] })}
                  </Button>
                ))}
                {passwordAllowed && (
                  <form
                    className="grid gap-3"
                    onSubmit={(e) =>
                      void form.handleSubmit(({ password }) => {
                        finish(action, undefined, password)
                      })(e)
                    }
                  >
                    <Input
                      type="password"
                      autoComplete="current-password"
                      required
                      placeholder={t('security.deleteAccount.passwordLabel')}
                      aria-label={t('security.deleteAccount.passwordLabel')}
                      {...form.register('password')}
                    />
                    <Button variant="destructive" type="submit">
                      {buttons[action]}
                    </Button>
                  </form>
                )}
              </>
            ) : null}
            {error && (
              <p role="alert" className="text-destructive">
                {failure ?? t('common:errors.generic')}
              </p>
            )}
            <Button variant="ghost" onClick={cancel}>
              {t('common:actions.cancel')}
            </Button>
          </fieldset>
        </DialogContent>
      </Dialog>
    </>
  )
}
