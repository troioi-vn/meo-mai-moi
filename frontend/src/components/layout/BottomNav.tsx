import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { SectionLink } from '@/components/navigation/SectionLink'
import { useAuth } from '@/hooks/use-auth'
import { useOfflinePetSession } from '@/hooks/use-offline-pet-session'
import { useOnscreenKeyboard } from '@/hooks/use-onscreen-keyboard'
import { getActiveSection, isFocusedRoute, mainSections } from '@/lib/main-sections'
import { cn } from '@/lib/utils'

/**
 * Floating section switcher for phones. `data-bottom-nav` makes index.css reserve
 * space for it at the end of the page and under toasts. An editor that opens
 * inside a page hides it with `data-hides-bottom-nav`.
 */
export function BottomNav() {
  const { t } = useTranslation('common')
  const { pathname } = useLocation()
  const { isAuthenticated } = useAuth()
  const { hasOfflinePetSession } = useOfflinePetSession()
  const isKeyboardOpen = useOnscreenKeyboard()

  if (!(isAuthenticated || hasOfflinePetSession) || isFocusedRoute(pathname)) return null

  const activeSection = getActiveSection(pathname)
  const activeIndex = activeSection ? mainSections.indexOf(activeSection) : -1

  return (
    <nav
      data-bottom-nav
      aria-label={t('nav.main')}
      className={cn(
        'pointer-events-none fixed inset-x-0 bottom-(--app-bottom-nav-offset) z-40 px-3 md:hidden',
        isKeyboardOpen && 'invisible'
      )}
    >
      <div className="pointer-events-auto relative mx-auto h-(--app-bottom-nav-height) max-w-md rounded-full border bg-background/95 p-1 shadow-lg backdrop-blur-lg">
        <div className="relative grid h-full grid-cols-4">
          <span
            aria-hidden="true"
            className={cn(
              'absolute inset-y-0 left-0 w-1/4 rounded-full bg-foreground/10 transition-[translate,opacity] duration-300 ease-out motion-reduce:transition-none',
              activeIndex < 0 && 'opacity-0'
            )}
            style={{ translate: `${String(Math.max(activeIndex, 0) * 100)}% 0` }}
          />
          {mainSections.map((section) => {
            const Icon = section.icon
            const isActive = section === activeSection
            return (
              <SectionLink
                key={section.id}
                section={section}
                className={cn(
                  'relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring-glow',
                  isActive ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground'
                )}
              >
                <Icon
                  className={cn('size-5', isActive && 'text-nav-active-icon')}
                  aria-hidden="true"
                />
                <span className="max-w-full truncate px-1 text-[11px] leading-none">
                  {t(section.labelKey)}
                </span>
              </SectionLink>
            )
          })}
        </div>
      </div>
    </nav>
  )
}
