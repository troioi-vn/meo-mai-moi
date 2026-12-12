import { useCallback, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/**
 * What the router stores with each history entry. `idx` 0 is where this tab
 * entered the app, and that entry has no key of its own.
 */
interface RouterHistoryState {
  idx?: number
  key?: string
}

const FIRST_ENTRY_KEY = 'default'

/** Shared, because a screen can have more than one back button. */
let isLeaving = false

/**
 * Returns to the previous screen, or to `fallback` when the app was opened on this one.
 *
 * Each screen is left once. History moves after the call returns, so a second
 * call, or a late one from a screen already left, would otherwise skip a screen.
 */
export function useGoBack() {
  const navigate = useNavigate()
  const { key } = useLocation()

  useEffect(() => {
    isLeaving = false
  }, [key])

  return useCallback(
    (fallback: string) => {
      const state = window.history.state as RouterHistoryState | null
      const hasLeft = state?.idx !== undefined && (state.key ?? FIRST_ENTRY_KEY) !== key
      if (isLeaving || hasLeft) return
      isLeaving = true

      if ((state?.idx ?? 0) > 0) {
        void navigate(-1)
      } else {
        void navigate(fallback, { replace: true })
      }
    },
    [key, navigate]
  )
}
