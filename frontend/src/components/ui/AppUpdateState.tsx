import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { claimAutomaticStaleAppRecovery, recoverFromStaleApp } from '@/pwa'

// A recovery that has not replaced the page by now has failed; offer the button again.
const RETRY_AFTER_MS = 10_000

/**
 * Shown when the running app can no longer load its own assets, which in
 * practice means a newer build has replaced it. The page is already broken,
 * so it recovers on its own. The button is for the case where the automatic
 * attempt was used up recently in this tab, which points at a loop rather
 * than a routine deploy.
 */
export const AppUpdateState: React.FC = () => {
  const { t } = useTranslation('common')
  const [isUpdating, setIsUpdating] = useState(false)
  const autoRecoveryCheckedRef = useRef(false)

  useEffect(() => {
    if (autoRecoveryCheckedRef.current) return
    autoRecoveryCheckedRef.current = true

    if (claimAutomaticStaleAppRecovery()) {
      setIsUpdating(true)
      void recoverFromStaleApp()
    }
  }, [])

  useEffect(() => {
    if (!isUpdating) return

    const timer = window.setTimeout(() => {
      setIsUpdating(false)
    }, RETRY_AFTER_MS)

    return () => {
      window.clearTimeout(timer)
    }
  }, [isUpdating])

  const handleUpdate = () => {
    if (isUpdating) return

    setIsUpdating(true)
    void recoverFromStaleApp()
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardContent className="py-12 text-center space-y-4">
          <RefreshCw className="mx-auto h-12 w-12 text-muted-foreground" />
          <h2 className="text-xl font-semibold text-foreground">{t('status.updateAvailable')}</h2>
          <p className="text-muted-foreground">{t('status.updateAvailableDescription')}</p>
          <div className="flex justify-center pt-2">
            <Button onClick={handleUpdate} disabled={isUpdating} aria-busy={isUpdating}>
              {isUpdating ? <Loader2 className="animate-spin" /> : null}
              {t('status.updateNow')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
