import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'react-router-dom'
import { hasBlockingDialogOpen } from '@/lib/blocking-dialog'
import { buildSyncSnapshot } from '@/lib/sync-snapshot'
import { setUpdateReloadGuard, triggerAppUpdate } from '@/pwa'
import { AppUpdateContext, type AppUpdateContextValue } from '@/contexts/app-update-context-store'

/**
 * Applies a new app version without asking. A pending update waits for a
 * moment when reloading costs the user nothing: the next page change, which
 * already replaces what they were looking at, or the app going to the
 * background. It never applies while a form holds unsaved input, a dialog is
 * open, offline work is still waiting to sync, or the device is offline. The
 * same check runs again at the reload itself, since activation takes a moment.
 */
export function AppUpdateProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const [dirtyForms, setDirtyForms] = useState<Record<string, boolean>>({})
  const [isUpdatePending, setIsUpdatePending] = useState(false)
  // Read at decision time rather than from render state: a form that unmounts
  // on navigation clears itself in the same commit the navigation effect runs.
  const dirtyFormsRef = useRef<Record<string, boolean>>({})
  const isUpdatePendingRef = useRef(false)
  const updateTriggeredRef = useRef(false)
  const previousPathnameRef = useRef(pathname)

  const hasDirtyForms = Object.values(dirtyForms).some(Boolean)

  const isSafeToReload = useCallback(() => {
    if (!onlineManager.isOnline()) {
      return false
    }

    if (Object.values(dirtyFormsRef.current).some(Boolean)) {
      return false
    }

    return !hasBlockingDialogOpen() && !buildSyncSnapshot(queryClient).hasActiveWork
  }, [queryClient])

  const applyUpdateIfSafe = useCallback(() => {
    if (!isUpdatePendingRef.current || updateTriggeredRef.current || !isSafeToReload()) {
      return
    }

    updateTriggeredRef.current = true
    triggerAppUpdate()
  }, [isSafeToReload])

  useEffect(() => {
    // A reload held back at the last moment (or a worker activated from
    // another tab) leaves the update pending for the next safe moment.
    setUpdateReloadGuard(isSafeToReload, () => {
      updateTriggeredRef.current = false
      isUpdatePendingRef.current = true
      setIsUpdatePending(true)
    })

    return () => {
      setUpdateReloadGuard(null)
    }
  }, [isSafeToReload])

  useEffect(() => {
    if (previousPathnameRef.current === pathname) {
      return
    }

    previousPathnameRef.current = pathname
    applyUpdateIfSafe()
  }, [pathname, applyUpdateIfSafe])

  useEffect(() => {
    if (!isUpdatePending) {
      return
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        applyUpdateIfSafe()
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [isUpdatePending, applyUpdateIfSafe])

  const requestAppUpdate = useCallback(() => {
    if (updateTriggeredRef.current) {
      return
    }

    isUpdatePendingRef.current = true
    setIsUpdatePending(true)
  }, [])

  const setDirtyFormState = useCallback((formId: string, isDirty: boolean) => {
    dirtyFormsRef.current = { ...dirtyFormsRef.current, [formId]: isDirty }
    setDirtyForms((current) => {
      if (current[formId] === isDirty) {
        return current
      }

      return {
        ...current,
        [formId]: isDirty,
      }
    })
  }, [])

  const clearDirtyFormState = useCallback((formId: string) => {
    const { [formId]: _cleared, ...remaining } = dirtyFormsRef.current
    dirtyFormsRef.current = remaining
    setDirtyForms((current) => {
      if (!(formId in current)) {
        return current
      }

      const { [formId]: _removed, ...next } = current
      return next
    })
  }, [])

  const value = useMemo<AppUpdateContextValue>(
    () => ({
      hasDirtyForms,
      isUpdatePending,
      requestAppUpdate,
      setDirtyFormState,
      clearDirtyFormState,
    }),
    [clearDirtyFormState, hasDirtyForms, isUpdatePending, requestAppUpdate, setDirtyFormState]
  )

  return <AppUpdateContext.Provider value={value}>{children}</AppUpdateContext.Provider>
}
