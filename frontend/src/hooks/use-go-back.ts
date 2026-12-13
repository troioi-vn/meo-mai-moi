import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/**
 * What the router stores with each history entry. `idx` 0 is where this tab
 * entered the app, and that entry has no key until it is replaced.
 */
interface RouterHistoryState {
  idx?: number
  key?: string
}

const FIRST_ENTRY_KEY = 'default'

/**
 * Key of the entry a step back is under way from. Shared, because a screen can
 * have more than one back button, and cleared only once the browser has moved.
 */
let leavingKey: string | null = null

const stepBackFrom = (key: string, stepBack: () => void) => {
  leavingKey = key
  window.addEventListener(
    'popstate',
    () => {
      leavingKey = null
    },
    { once: true }
  )
  stepBack()
}

/**
 * Returns to the previous screen, or to `fallback` when the app was opened on this one.
 *
 * Each screen is left once. History moves after the call returns, so a second
 * call, or a late one from a screen already left, would otherwise skip a screen.
 */
export function useGoBack() {
  const navigate = useNavigate()
  const { key } = useLocation()

  return useCallback(
    (fallback: string) => {
      const state = window.history.state as RouterHistoryState | null
      const hasLeft = state?.idx !== undefined && (state.key ?? FIRST_ENTRY_KEY) !== key
      if (leavingKey === key || hasLeft) return

      if ((state?.idx ?? 0) > 0) {
        stepBackFrom(key, () => void navigate(-1))
      } else {
        void navigate(fallback, { replace: true })
      }
    },
    [key, navigate]
  )
}
