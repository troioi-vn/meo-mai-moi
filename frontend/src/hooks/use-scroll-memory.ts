import { useEffect, useLayoutEffect, useRef } from 'react'
import { NavigationType, useLocation, useNavigationType } from 'react-router-dom'

const STORAGE_KEY = 'scroll-positions'
const MAX_ENTRIES = 50
/** How long a restored page may keep loading before its position is left alone. */
const RESTORE_WINDOW_MS = 3000
const USER_INPUT_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

const readPositions = (): Map<string, number> => {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY)
    return new Map(stored ? (JSON.parse(stored) as [string, number][]) : [])
  } catch {
    return new Map()
  }
}

const writePositions = (positions: Map<string, number>) => {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...positions].slice(-MAX_ENTRIES)))
  } catch {
    // Without storage, positions last until the page reloads.
  }
}

const isReturningToDocument = () => {
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  return entry?.type === 'reload' || entry?.type === 'back_forward'
}

const topSegment = (pathname: string) => pathname.split('/')[1]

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
  const positions = useRef<Map<string, number> | null>(null)
  const current = useRef<{ entry: string; pathname: string } | null>(null)
  const isRestoring = useRef(false)

  useEffect(() => {
    const previousMode = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'

    const remember = () => {
      if (isRestoring.current || !current.current || !positions.current) return
      const { entry } = current.current
      positions.current.delete(entry)
      positions.current.set(entry, window.scrollY)
    }
    const persist = () => {
      if (positions.current) writePositions(positions.current)
    }
    window.addEventListener('scroll', remember, { passive: true })
    window.addEventListener('pagehide', persist)
    return () => {
      window.history.scrollRestoration = previousMode
      window.removeEventListener('scroll', remember)
      window.removeEventListener('pagehide', persist)
    }
  }, [])

  useLayoutEffect(() => {
    positions.current ??= readPositions()
    const previous = current.current
    // The first entry of every document has the same key, so the path is part of the name.
    const entry = `${key}:${pathname}`
    if (previous?.entry === entry) return
    current.current = { entry, pathname }

    if (navigationType === NavigationType.Pop) {
      if (!previous && !isReturningToDocument()) return
      const top = positions.current.get(entry) ?? 0
      if (top === 0) {
        window.scrollTo(0, 0)
        return
      }
      isRestoring.current = true
      return restoreScroll(top, () => {
        isRestoring.current = false
      })
    }

    if (!previous || previous.pathname === pathname || window.location.hash) return
    // A replaced entry is usually the same screen with another tab open.
    const isSameScreen =
      navigationType === NavigationType.Replace &&
      topSegment(previous.pathname) === topSegment(pathname)
    if (!isSameScreen) window.scrollTo(0, 0)
  }, [key, pathname, navigationType])
}
