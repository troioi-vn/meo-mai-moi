import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router-dom'
import { AppUpdateProvider } from '@/contexts/app-update-context'

/**
 * Renders AppUpdateProvider inside the router and query client it reads, and
 * hands back `navigate` so a test can make the in-app navigation that applies
 * a pending update.
 */
export function createAppUpdateHarness() {
  const queryClient = new QueryClient()
  const handle: { navigate: NavigateFunction | null } = { navigate: null }

  function NavigateProbe() {
    const navigate = useNavigate()
    useEffect(() => {
      handle.navigate = navigate
    }, [navigate])
    return null
  }

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/start']}>
          <AppUpdateProvider>
            <NavigateProbe />
            {children}
          </AppUpdateProvider>
        </MemoryRouter>
      </QueryClientProvider>
    )
  }

  function navigate(to: string) {
    if (!handle.navigate) throw new Error('Router not mounted')
    void handle.navigate(to)
  }

  return { Wrapper, navigate }
}

export function appendBlockingDialogOverlay() {
  const overlay = document.createElement('div')
  overlay.setAttribute('data-slot', 'dialog-overlay')
  document.body.appendChild(overlay)
  return overlay
}

export function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state })
  document.dispatchEvent(new Event('visibilitychange'))
}
