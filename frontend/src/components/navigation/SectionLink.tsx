import { useLayoutEffect, useRef, type ComponentProps, type MouseEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { consumeListScrollPosition } from '@/lib/scroll-restoration'
import { getActiveSection, isSectionRoot, type MainSection } from '@/lib/main-sections'

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey

/**
 * Link to a main section. It opens the section at the top of the page, and
 * scrolls up when the section's main screen is already open.
 */
export function SectionLink({
  section,
  ...props
}: { section: MainSection } & Omit<ComponentProps<typeof Link>, 'to' | 'onClick'>) {
  const { pathname } = useLocation()
  const scrollOnArrival = useRef(false)
  const isRoot = isSectionRoot(section, pathname)
  const isActive = getActiveSection(pathname) === section

  // The router keeps the scroll position, so a tab opened from far down a list
  // would otherwise start far down too.
  useLayoutEffect(() => {
    if (!scrollOnArrival.current) return
    scrollOnArrival.current = false
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <Link
      {...props}
      to={section.to}
      aria-current={isRoot ? 'page' : isActive ? 'true' : undefined}
      onClick={(event) => {
        if (!isPlainClick(event)) return
        if (!isRoot) {
          scrollOnArrival.current = true
          // Lists restore this when they mount, which is meant for going back.
          consumeListScrollPosition(section.to)
          return
        }
        event.preventDefault()
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
      }}
    />
  )
}
