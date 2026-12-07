import { registerSW } from 'virtual:pwa-register'

// Enhanced service worker registration for PWA
// Provides update detection, periodic checks, and iOS focus-based updates
let swRegistration: ServiceWorkerRegistration | undefined
let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined
let needsRefreshCallback: (() => void) | null = null
let pwaUpdatePending = false
let updateInProgress = false
let staleAppRecoveryInProgress = false
let updateReloadFallbackTimer: number | undefined
let updateReloadGuard: (() => boolean) | null = null
let onUpdateReloadDeferred: (() => void) | null = null
// A held-back update: 'reload' when the new worker already controls the page
// (or recovery already cleaned up), 'recovery' when it never took over, so a
// plain reload would be answered by the old worker's shell.
let deferredUpdate: 'reload' | 'recovery' | null = null

const FORCE_RELOAD_ON_UPDATE = import.meta.env.VITE_FORCE_RELOAD_ON_UPDATE === 'true'
const UPDATE_RELOAD_FALLBACK_MS = 4000
const LEGACY_BUILD_SCOPE_PATHNAME = '/build/'
// Workbox names its precache `workbox-precache-v2-<origin>`; `cleanupOutdatedCaches`
// leaves earlier revisions behind under the same prefix.
const PRECACHE_CACHE_NAME_PREFIX = 'workbox-precache'
// Each cache or service worker call in the recovery gets this long. Some
// webviews (Telegram's Android one among them) leave these promises pending,
// and a recovery that waits on them never reaches the reload.
const RECOVERY_STEP_TIMEOUT_MS = 2000
// If the page is still here this long after the reload, navigate to a fresh URL.
const FRESH_LOAD_FALLBACK_MS = 5000
const FRESH_LOAD_PARAM = '_fresh'
const AUTO_RECOVERY_STORAGE_KEY = 'meo:stale-app-auto-recovery-at'
const AUTO_RECOVERY_INTERVAL_MS = 5 * 60 * 1000

/** Resolves with the promise, or with undefined once `ms` passes. Never rejects. */
async function settleWithin<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise.catch(() => undefined),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => {
          resolve(undefined)
        }, ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export function setNeedsRefreshCallback(callback: (() => void) | null) {
  needsRefreshCallback = callback
}

function clearUpdateReloadFallback() {
  if (updateReloadFallbackTimer === undefined || typeof window === 'undefined') return

  window.clearTimeout(updateReloadFallbackTimer)
  updateReloadFallbackTimer = undefined
}

function reloadPageForUpdate() {
  if (typeof window === 'undefined') return

  window.location.reload()
}

function isBrowserOnline() {
  try {
    return navigator.onLine
  } catch {
    return true
  }
}

/**
 * Lets the app veto an update reload. Activation takes a moment, and the
 * user may have started typing or gone offline since the update was
 * started, so the reload asks again instead of trusting the earlier check.
 * `onDeferred` hears about a reload that was held back, so the caller can
 * keep the update pending and try at the next safe moment.
 */
export function setUpdateReloadGuard(guard: (() => boolean) | null, onDeferred?: () => void) {
  updateReloadGuard = guard
  onUpdateReloadDeferred = guard ? (onDeferred ?? null) : null
}

function canReloadForUpdate() {
  if (!isBrowserOnline()) return false

  try {
    return updateReloadGuard?.() ?? true
  } catch {
    return true
  }
}

function deferUpdateReload(kind: 'reload' | 'recovery' = 'reload') {
  console.log(`[PWA] Update ${kind} deferred until it is safe`)
  clearUpdateReloadFallback()
  updateInProgress = false
  deferredUpdate = kind
  onUpdateReloadDeferred?.()
}

function reloadForUpdateIfSafe() {
  if (!canReloadForUpdate()) {
    deferUpdateReload()
    return
  }

  deferredUpdate = null
  reloadPageForUpdate()
}

function scheduleUpdateReloadFallback() {
  if (typeof window === 'undefined') return

  clearUpdateReloadFallback()
  updateReloadFallbackTimer = window.setTimeout(() => {
    updateReloadFallbackTimer = undefined
    if (!canReloadForUpdate()) {
      deferUpdateReload('recovery')
      return
    }

    console.warn('[PWA] Service worker update did not reload in time; recovering from stale app')
    updateInProgress = false
    void recoverFromStaleApp({ guarded: true })
  }, UPDATE_RELOAD_FALLBACK_MS)
}

function reloadWhenServiceWorkerTakesControl() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return

  navigator.serviceWorker.addEventListener(
    'controllerchange',
    () => {
      clearUpdateReloadFallback()
      updateInProgress = false
      reloadForUpdateIfSafe()
    },
    { once: true }
  )
}

export function triggerAppUpdate() {
  pwaUpdatePending = false

  if (deferredUpdate === 'reload') {
    reloadForUpdateIfSafe()
    return
  }

  if (deferredUpdate === 'recovery') {
    deferredUpdate = null
    void recoverFromStaleApp({ guarded: true })
    return
  }

  if (updateInProgress) {
    return
  }

  updateInProgress = true
  scheduleUpdateReloadFallback()
  reloadWhenServiceWorkerTakesControl()

  if (!updateSW) {
    console.warn('[PWA] Update requested before service worker updater was ready; recovering')
    updateInProgress = false
    void recoverFromStaleApp({ guarded: true })
    return
  }

  void updateSW(true).catch((error: unknown) => {
    console.warn('[PWA] Service worker update failed; recovering from stale app', error)
    updateInProgress = false
    void recoverFromStaleApp({ guarded: true })
  })
}

/**
 * Deletes the precached app shell so no worker can serve it again.
 *
 * Unregistering alone does not achieve this. A worker keeps controlling the
 * clients it already has until they are gone, which includes the page that is
 * about to reload, and while it controls that page `navigateFallback` answers
 * every navigation from the precache. The obsolete shell then comes back with
 * the same chunk URLs the deploy already deleted, and the update prompt
 * reappears - the reload looks like it did nothing. Emptying the precache
 * makes Workbox's precache strategy fall through to the network instead, so
 * recovery no longer depends on how quickly the browser releases the worker.
 *
 * Only the Workbox precache goes. `media-cache-v2` and `image-cache` hold user
 * photos that are still valid and expensive to fetch again, and hashed entries
 * in `build-asset-cache` can never be stale because a new build renames them.
 *
 * Skipped when the browser reports it is offline: the precache is the only copy
 * of the app there, and there would be nothing to replace it with.
 */
async function dropPrecachedAppShell() {
  if (typeof caches === 'undefined') {
    return
  }

  try {
    if (!navigator.onLine) {
      console.warn('[PWA] Offline; keeping the precached app shell as the only copy of the app')
      return
    }
  } catch {
    // A partial navigator must not stop the recovery below.
  }

  try {
    const cacheNames = (await settleWithin(caches.keys(), RECOVERY_STEP_TIMEOUT_MS)) ?? []

    // The lookup can take seconds; the connection may have dropped meanwhile.
    if (!isBrowserOnline()) {
      console.warn('[PWA] Went offline; keeping the precached app shell')
      return
    }

    await settleWithin(
      Promise.allSettled(
        cacheNames
          .filter((cacheName) => cacheName.startsWith(PRECACHE_CACHE_NAME_PREFIX))
          .map((cacheName) => caches.delete(cacheName))
      ),
      RECOVERY_STEP_TIMEOUT_MS
    )
  } catch (error: unknown) {
    console.warn('[PWA] Could not drop the precached app shell', error)
  }
}

/**
 * Navigates to the current URL with a throwaway query parameter. Used when a
 * plain reload did not replace the page: a different URL is a new navigation
 * that no in-memory or HTTP cache entry can answer. `stripFreshLoadMarker`
 * removes the parameter again on the next boot.
 */
function forceFreshLoad() {
  try {
    const url = new URL(window.location.href)
    url.searchParams.set(FRESH_LOAD_PARAM, Date.now().toString(36))
    window.location.replace(url.toString())
  } catch {
    window.location.reload()
  }
}

/** Removes the parameter `forceFreshLoad` adds, before the router reads the URL. */
export function stripFreshLoadMarker() {
  if (typeof window === 'undefined') return

  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has(FRESH_LOAD_PARAM)) return

    url.searchParams.delete(FRESH_LOAD_PARAM)
    window.history.replaceState(window.history.state, '', url.toString())
  } catch {
    // The marker is cosmetic; leaving it in the URL breaks nothing.
  }
}

/**
 * Escapes a worker that keeps serving an obsolete app shell after a deploy.
 * This is reserved for failed update activation and chunk-load errors, where
 * the current page cannot recover without a network navigation.
 *
 * Every step is time-limited and the reload always happens. If the page is
 * still here after that, a fresh-URL navigation follows.
 *
 * `guarded` is for recovery that an update started while the page still
 * works: both navigations ask the reload guard first, and a refusal keeps the
 * update pending instead of discarding what the user started in the meantime.
 * The chunk-error screen recovers unguarded, since that page is already broken.
 */
export async function recoverFromStaleApp({ guarded = false }: { guarded?: boolean } = {}) {
  if (staleAppRecoveryInProgress || typeof window === 'undefined') {
    return
  }

  staleAppRecoveryInProgress = true
  clearUpdateReloadFallback()

  // Ask before touching anything: once the precache is gone there is no
  // going back, and holding the update after that would leave a page whose
  // next offline launch has no shell.
  if (guarded && !canReloadForUpdate()) {
    staleAppRecoveryInProgress = false
    deferUpdateReload('recovery')
    return
  }

  try {
    await dropPrecachedAppShell()

    // Offline, the worker and its precache are the only way the app starts
    // again; dropPrecachedAppShell keeps the precache for the same reason.
    if (!isBrowserOnline()) {
      console.warn('[PWA] Offline; keeping the service worker that serves the app shell')
    } else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registrations =
        (await settleWithin(
          navigator.serviceWorker.getRegistrations(),
          RECOVERY_STEP_TIMEOUT_MS
        )) ?? []
      // Same as the precache: recheck after the lookup, right before acting.
      if (!isBrowserOnline()) {
        throw new Error('went offline; keeping the service worker')
      }
      await settleWithin(
        Promise.allSettled(registrations.map((registration) => registration.unregister())),
        RECOVERY_STEP_TIMEOUT_MS
      )
    }
  } catch (error: unknown) {
    console.warn('[PWA] Stale app cleanup incomplete; reloading anyway', error)
  }

  // A page that reloads takes this flag with it. One that does not must
  // let the next attempt run instead of returning early.
  staleAppRecoveryInProgress = false

  if (guarded && !canReloadForUpdate()) {
    deferUpdateReload()
    return
  }

  window.setTimeout(() => {
    if (guarded && !canReloadForUpdate()) {
      deferUpdateReload()
      return
    }
    forceFreshLoad()
  }, FRESH_LOAD_FALLBACK_MS)
  reloadPageForUpdate()
}

/**
 * Claims the one automatic recovery allowed per AUTO_RECOVERY_INTERVAL_MS in
 * this tab. A build that is broken on the server would otherwise reload,
 * fail the same way, and reload again forever. Returns false when the last
 * automatic recovery was too recent, so the caller shows a button instead.
 */
export function claimAutomaticStaleAppRecovery(now = Date.now()): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(AUTO_RECOVERY_STORAGE_KEY))
    if (Number.isFinite(last) && last > 0 && now - last < AUTO_RECOVERY_INTERVAL_MS) {
      return false
    }

    window.sessionStorage.setItem(AUTO_RECOVERY_STORAGE_KEY, String(now))
    return true
  } catch {
    // Without storage there is no way to tell a loop from a first failure.
    return false
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') {
    return false
  }

  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  ) {
    return true
  }

  return (navigator as Navigator & { standalone?: boolean }).standalone === true
}

function shouldUnregisterLegacyBuildWorker(registration: ServiceWorkerRegistration) {
  try {
    return new URL(registration.scope).pathname === LEGACY_BUILD_SCOPE_PATHNAME
  } catch {
    return false
  }
}

async function cleanupLegacyBuildScopedServiceWorkers() {
  const registrations = await navigator.serviceWorker.getRegistrations()
  const legacyRegistrations = registrations.filter(shouldUnregisterLegacyBuildWorker)

  if (legacyRegistrations.length === 0) {
    return
  }

  console.log('[PWA] Removing legacy build-scoped service worker registrations')
  await Promise.allSettled(legacyRegistrations.map((registration) => registration.unregister()))
}

function registerAppServiceWorker() {
  updateSW = registerSW({
    immediate: true,

    onNeedRefresh() {
      console.log('[PWA] New version available')

      if (pwaUpdatePending) {
        console.log('[PWA] Update already pending; skipping duplicate refresh prompt')
        return
      }

      pwaUpdatePending = true

      // If explicitly enabled, reload immediately when a new SW is ready.
      // This is the strongest guarantee that users will move to the latest deploy.
      if (FORCE_RELOAD_ON_UPDATE) {
        console.log('[PWA] Forcing reload to apply update')
        triggerAppUpdate()
        return
      }

      if (needsRefreshCallback) {
        needsRefreshCallback()
      }
    },

    // Without this the plugin reloads by itself as soon as the new worker
    // takes control, which would skip the reload guard.
    onNeedReload() {
      clearUpdateReloadFallback()
      updateInProgress = false
      reloadForUpdateIfSafe()
    },

    onOfflineReady() {
      console.log('[PWA] App ready to work offline')
    },

    onRegisteredSW(swUrl, registration) {
      console.log('[PWA] Service worker registered:', swUrl)
      swRegistration = registration

      if (registration) {
        // Periodic update checks every hour for long-lived sessions
        setInterval(
          () => {
            console.log('[PWA] Checking for updates...')
            registration.update().catch((err: unknown) => {
              console.warn('[PWA] Update check failed:', err)
            })
          },
          60 * 60 * 1000
        )
      }
    },

    onRegisterError(error) {
      console.error('[PWA] Registration failed:', error)
    },
  })

  // iOS/Safari: Check for updates when app regains focus
  // iOS doesn't check as frequently in background
  window.addEventListener('focus', () => {
    if (swRegistration) {
      console.log('[PWA] Focus event - checking for updates')
      swRegistration.update().catch(() => {
        // Ignore errors on focus check
      })
    }
  })
}

/**
 * Registers the PWA service worker.
 *
 * Important: this must be called from the real browser entrypoint (`main.tsx`).
 * It is intentionally NOT run at module import time so tests can safely import
 * helpers like `setNeedsRefreshCallback` without bootstrapping the whole app.
 */
export function initPwaServiceWorker() {
  if (typeof window === 'undefined') return
  if (!('serviceWorker' in navigator)) return
  void cleanupLegacyBuildScopedServiceWorkers()
    .catch((error: unknown) => {
      console.warn('[PWA] Legacy service worker cleanup failed:', error)
    })
    .finally(registerAppServiceWorker)
}
