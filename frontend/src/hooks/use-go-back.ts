import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

/** The router numbers its history entries, and 0 is where this tab entered the app. */
const hasPreviousScreen = () => {
  const state = window.history.state as { idx?: number } | null
  return (state?.idx ?? 0) > 0
}

/** Returns to the previous screen, or to `fallback` when the app was opened on this one. */
export function useGoBack() {
  const navigate = useNavigate()

  return useCallback(
    (fallback: string) => {
      if (hasPreviousScreen()) {
        void navigate(-1)
      } else {
        void navigate(fallback, { replace: true })
      }
    },
    [navigate]
  )
}
