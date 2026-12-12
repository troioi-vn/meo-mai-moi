import { useEffect, useEffectEvent, useRef } from 'react'
import { registerBrowserHistoryGuard } from '@/lib/browser-history-guard'

export function useDraftHistoryGuard({
  open,
  dirty,
  busy,
  onBackRequested,
}: {
  open: boolean
  dirty: boolean
  busy: boolean
  onBackRequested: () => void
}) {
  const approved = useRef(false)
  const originalIndex = useRef<number | undefined>(undefined)
  const pendingStep = useRef(0)
  const requestDiscard = useEffectEvent(onBackRequested)

  useEffect(() => {
    if (!open) return
    approved.current = false
    pendingStep.current = 0
    originalIndex.current = (window.history.state as { idx?: number } | null)?.idx
  }, [open])

  useEffect(() => {
    if (!open || (!dirty && !busy)) return

    const index = originalIndex.current
    const unregister = registerBrowserHistoryGuard((event) => {
      if (approved.current) return
      const nextIndex = (event.state as { idx?: number } | null)?.idx
      if (index === undefined || nextIndex === undefined) return
      if (index === nextIndex) {
        if (pendingStep.current !== 0) requestDiscard()
        return
      }

      // Restore the current history entry before BrowserRouter dismisses the sheet.
      event.stopImmediatePropagation()
      pendingStep.current = busy ? 0 : nextIndex - index
      window.history.go(index - nextIndex)
    })
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!approved.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      unregister()
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [busy, dirty, open])

  return {
    cancelBack() {
      pendingStep.current = 0
    },
    continueBack() {
      const step = pendingStep.current
      // A routed Close can itself call navigate(-1) after confirmation.
      approved.current = true
      if (step === 0) return false
      pendingStep.current = 0
      window.history.go(step)
      return true
    },
  }
}
