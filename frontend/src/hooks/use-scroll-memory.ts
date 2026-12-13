import { useEffect, useLayoutEffect, useRef } from 'react'
import { NavigationType, useLocation, useNavigationType } from 'react-router-dom'
import {
  getScrollPosition,
  persistScrollPositions,
  setScrollPosition,
} from '@/lib/scroll-positions'

/** How long a restored page may keep loading before its position is left alone. */
const RESTORE_WINDOW_MS = 3000
const USER_INPUT_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

const isReturningToDocument = () => {
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  return entry?.type === 'reload' || entry?.type === 'back_forward'
}

/** Tabs inside a screen, such as /finance/1/accounts and /finance/1/pets. */
const areTabsOfOneScreen = (from: string, to: string) => {
  const [a, b] = [from.split('/'), to.split('/')]
  return a[1] === b[1] && a.length === b.length
}

/** Scrolls to `top`, repeating as late content makes the page taller, until the user takes over. */
function restoreScroll(top: number, onDone: () => void) {
  const apply = () => {
    window.scrollTo(0, top)
  }
  const observer = new ResizeObserver(apply)
  const stop = () => {
    observer.disconnect()
    window.clearTimeout(timer)
    for (const event of USER_INPUT_EVENTS) window.removeEventListener(event, stop)
    onDone()
  }
  const timer = window.setTimeout(stop, RESTORE_WINDOW_MS)
  for (const event of USER_INPUT_EVENTS) {
    window.addEventListener(event, stop, { passive: true })
  }
  apply()
  observer.observe(document.body)
  return stop
}

/** New screens open at the top. Going back returns to where each screen was left. */
export function useScrollMemory() {
  const { key, pathname } = useLocation()
  const navigationType = useNavigationType()
  const current = useRef<{ entry: string; pathname: string } | null>(null)
  const isRestoring = useRef(false)

  useEffect(() => {
    const previousMode = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'

    const remember = () => {
      if (isRestoring.current || !current.current) return
      setScrollPosition(current.current.entry, window.scrollY)
    }
    window.addEventListener('scroll', remember, { passive: true })
    window.addEventListener('pagehide', persistScrollPositions)
    return () => {
      window.history.scrollRestoration = previousMode
      window.removeEventListener('scroll', remember)
      window.removeEventListener('pagehide', persistScrollPositions)
    }
  }, [])

  useLayoutEffect(() => {
    const previous = current.current
    // The first entry of every document has the same key, so the path is part of the name.
    const entry = `${key}:${pathname}`
    if (previous?.entry === entry) return
    current.current = { entry, pathname }

    if (navigationType === NavigationType.Pop) {
      if (!previous && !isReturningToDocument()) return
      const top = getScrollPosition(entry) ?? 0
      if (top === 0) {
        window.scrollTo(0, 0)
        return
      }
      isRestoring.current = true
      return restoreScroll(top, () => {
        isRestoring.current = false
      })
    }

    if (!previous || window.location.hash) return
    const isSameScreen =
      previous.pathname === pathname ||
      (navigationType === NavigationType.Replace && areTabsOfOneScreen(previous.pathname, pathname))
    if (!isSameScreen) window.scrollTo(0, 0)
    // The page may not scroll again before it reloads, so the new entry starts with a position.
    setScrollPosition(entry, window.scrollY)
  }, [key, pathname, navigationType])
}
