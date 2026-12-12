let popStateGuard: ((event: PopStateEvent) => void) | undefined

function handlePopState(event: PopStateEvent) {
  popStateGuard?.(event)
}

// Install before BrowserRouter so a guard can restore an entry before the router renders it.
export function installBrowserHistoryGuard() {
  window.addEventListener('popstate', handlePopState)
}

export function registerBrowserHistoryGuard(guard: (event: PopStateEvent) => void) {
  popStateGuard = guard
  return () => {
    if (popStateGuard === guard) popStateGuard = undefined
  }
}
