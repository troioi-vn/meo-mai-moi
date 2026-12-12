import { useCallback, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/** What the router stores with each history entry. `idx` 0 is where this tab entered the app. */
interface RouterHistoryState {
  idx?: number
  key?: string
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
  const isLeaving = useRef(false)

  useEffect(() => {
    isLeaving.current = false
  }, [key])

  return useCallback(
    (fallback: string) => {
      const state = window.history.state as RouterHistoryState | null
      const hasLeft = state?.key !== undefined && state.key !== key
      if (isLeaving.current || hasLeft) return
      isLeaving.current = true

      if ((state?.idx ?? 0) > 0) {
        void navigate(-1)
      } else {
        void navigate(fallback, { replace: true })
      }
    },
    [key, navigate]
  )
}
