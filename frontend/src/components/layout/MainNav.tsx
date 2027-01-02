import React from 'react'
import { ArrowLeft, PawPrint, MessageCircle } from 'lucide-react'
import { currentDestination, withDestination } from '@/lib/auth-destination'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { NotificationBell } from '@/components/notifications/NotificationBell'
import { UserMenu } from '@/components/user/UserMenu'
import { Skeleton } from '@/components/ui/skeleton'
import { ImpersonationIndicator } from '@/components/layout/ImpersonationBanner'
import { AdminPanelLink } from '@/components/user/AdminPanelLink'
import { LanguageSwitcherCompact } from '@/components/LanguageSwitcherCompact'
import { OfflineBadge } from '@/components/layout/OfflineBadge'
import { useNotifications } from '@/contexts/NotificationProvider'
import { cn } from '@/lib/utils'
import { getActiveSection, mainSections } from '@/lib/main-sections'
import { getParentPath } from '@/lib/parent-path'
import { useGoBack } from '@/hooks/use-go-back'
import { SectionLink } from '@/components/navigation/SectionLink'
import { MobileScreenTitle } from '@/components/layout/MobileScreenTitle'

interface NavIconLinkProps {
  to: string
  label: string
  icon: React.ReactNode
  badgeCount?: number
  active?: boolean
}

function NavIconLink({ to, label, icon, badgeCount = 0, active }: NavIconLinkProps) {
  const hasBadge = badgeCount > 0
  const badgeText = badgeCount > 9 ? '9+' : String(badgeCount)
  const ariaLabel = hasBadge ? `${label} (${badgeText} unread)` : label

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={ariaLabel}
      title={label}
      className={cn('relative min-h-11 min-w-11', active && 'text-primary')}
      asChild
    >
      <Link to={to}>
        {icon}
        <span className="sr-only">{label}</span>
        {hasBadge && (
          <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] leading-none text-white">
            {badgeText}
          </span>
        )}
      </Link>
    </Button>
  )
}

const MainNav = ({
  main,
  showAuthenticatedChrome,
}: {
  main?: HTMLElement | null
  showAuthenticatedChrome: boolean
}) => {
  const { t } = useTranslation('common')
  const { isLoading, user } = useAuth()
  const isVerified = Boolean(user?.email_verified_at)
  const { unreadMessageCount } = useNotifications()
  const location = useLocation()

  const activeSection = getActiveSection(location.pathname)
  const goBack = useGoBack()
  // An open chat has its own back button.
  const isInChat = location.pathname.startsWith('/messages/')
  const parentPath = isInChat
    ? undefined
    : getParentPath(location.pathname, showAuthenticatedChrome)
  const isOnMessages = location.pathname.startsWith('/messages')
  const isAuthEntryPage = location.pathname === '/login' || location.pathname === '/register'
  // These pages carry their own language switcher.
  const hasOwnLanguageSwitcher =
    isAuthEntryPage || /^\/(forgot-password|password\/reset)(\/|$)/.test(location.pathname)
  const destination =
    isAuthEntryPage || /^\/(requests|pets|invite)\//.test(location.pathname)
      ? currentDestination(location)
      : '/'

  return (
    <header
      data-slim-header={showAuthenticatedChrome || undefined}
      className="fixed inset-x-0 top-0 z-50 w-full transform-gpu border-b bg-background/95 backdrop-blur will-change-transform supports-backdrop-filter:bg-background/60"
    >
      <div className="container mx-auto flex h-(--app-header-height) items-center justify-between gap-2 px-3 pt-[env(safe-area-inset-top)] sm:px-4">
        {parentPath && (
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2 min-h-11 min-w-11 md:hidden"
            aria-label={t('actions.goBack')}
            onClick={() => {
              goBack(parentPath)
            }}
          >
            <ArrowLeft className="size-6" />
          </Button>
        )}
        {/* Left: main sections. Phones have them in BottomNav. */}
        {showAuthenticatedChrome ? (
          <>
            {main && <MobileScreenTitle main={main} />}
            <nav aria-label={t('nav.main')} className="hidden items-center gap-1 md:flex">
              {mainSections.map((section) => {
                const Icon = section.icon
                return (
                  <Button
                    key={section.id}
                    variant="ghost"
                    className={cn(
                      'h-11 px-3',
                      section === activeSection ? 'bg-accent' : 'text-muted-foreground'
                    )}
                    asChild
                  >
                    <SectionLink section={section}>
                      <Icon
                        className={cn(
                          'size-5',
                          section === activeSection && 'text-nav-active-icon'
                        )}
                        aria-hidden="true"
                      />
                      {t(section.labelKey)}
                    </SectionLink>
                  </Button>
                )
              })}
            </nav>
          </>
        ) : (
          <nav
            aria-label={t('nav.main')}
            className={cn('mr-auto', parentPath && 'hidden md:block')}
          >
            <NavIconLink
              to="/requests"
              label={t('nav.requests')}
              icon={<PawPrint className="size-6" />}
              active={activeSection?.id === 'requests'}
            />
          </nav>
        )}

        {/* Right: Actions */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {isLoading ? (
            <Skeleton className="h-9 w-24" />
          ) : (
            <>
              <OfflineBadge />
              {showAuthenticatedChrome ? (
                <>
                  <ImpersonationIndicator />
                  <AdminPanelLink />
                  {isVerified && (
                    <NavIconLink
                      to="/messages"
                      label={t('nav.messages')}
                      icon={<MessageCircle className="size-6" />}
                      badgeCount={unreadMessageCount}
                      active={isOnMessages}
                    />
                  )}
                  {isVerified && <NotificationBell />}
                  <UserMenu />
                </>
              ) : (
                <>
                  {!hasOwnLanguageSwitcher && <LanguageSwitcherCompact />}
                  <Button variant="outline" asChild>
                    <Link to={withDestination('/login', destination)}>{t('nav.login')}</Link>
                  </Button>
                  <Button asChild>
                    <Link to={withDestination('/register', destination)}>{t('nav.register')}</Link>
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  )
}

export default MainNav
