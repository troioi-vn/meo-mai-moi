import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { userErrorMessage } from '@/lib/user-error-message'
import {
  deletePushSubscriptions as deletePushSubscription,
  postPushSubscriptions as upsertPushSubscription,
} from '@/api/generated/notifications/notifications'
import {
  getServiceWorkerRegistration,
  normaliseSubscriptionJSON,
  urlBase64ToUint8Array,
} from '@/lib/web-push'
import { getBrowserEnvironment } from '@/lib/browser-environment'
import { useInputsChanged } from '@/hooks/use-inputs-changed'

export type DevicePushStatus = 'checking' | 'enabled' | 'disabled' | 'error'

type PermissionState = 'unsupported' | NotificationPermission

/** A setup failure whose message is already translated. Browser exceptions never are. */
class PushSetupError extends Error {}

const pushErrorMessage = (error: unknown, fallback: string): string =>
  error instanceof PushSetupError ? error.message : userErrorMessage(error, fallback)

const detectDeviceNotificationSupport = (): boolean =>
  typeof window !== 'undefined' &&
  'Notification' in window &&
  'serviceWorker' in navigator &&
  'PushManager' in window

const readPushStatus = async (): Promise<'enabled' | 'disabled'> => {
  const registration = await getServiceWorkerRegistration()
  if (!registration) return 'disabled'
  const subscription = await registration.pushManager.getSubscription()
  return subscription ? 'enabled' : 'disabled'
}

export function usePushNotifications() {
  const { t } = useTranslation(['settings'])
  const browserEnvironment = useMemo(() => getBrowserEnvironment(), [])
  const isLikelyInAppBrowser = browserEnvironment.isLikelyInAppBrowser
  const isTelegramMiniApp = browserEnvironment.isTelegramMiniApp

  const [supportsDeviceNotifications] = useState(detectDeviceNotificationSupport)
  const [permission, setPermission] = useState<PermissionState>(() =>
    supportsDeviceNotifications ? Notification.permission : 'unsupported'
  )
  const [requestingPermission, setRequestingPermission] = useState(false)
  const [pushStatus, setPushStatus] = useState<DevicePushStatus>(
    supportsDeviceNotifications ? 'checking' : 'disabled'
  )
  const [pushSyncing, setPushSyncing] = useState(false)
  const [pushError, setPushError] = useState<string | null>(null)

  const refreshPushState = useCallback(async () => {
    if (!supportsDeviceNotifications) {
      return
    }
    await readPushStatus().then(setPushStatus, (error: unknown) => {
      setPushError(
        pushErrorMessage(error, t('settings:notifications.device.errors.statusCheckFailed'))
      )
      setPushStatus('error')
    })
  }, [supportsDeviceNotifications, t])

  // Reset the status during render; the effect below reads the subscription.
  const statusInputsChanged = useInputsChanged([
    supportsDeviceNotifications,
    permission,
    refreshPushState,
  ])
  if (statusInputsChanged && supportsDeviceNotifications) {
    if (permission === 'denied') {
      setPushStatus('disabled')
    } else {
      setPushStatus('checking')
      setPushError(null)
    }
  }

  useEffect(() => {
    if (!supportsDeviceNotifications || permission === 'denied') {
      return
    }
    void refreshPushState()
  }, [supportsDeviceNotifications, permission, refreshPushState])

  useEffect(() => {
    if (!supportsDeviceNotifications || typeof window === 'undefined') {
      return
    }

    const handleMessage = (event: MessageEvent) => {
      const data = event.data as { type?: unknown } | null | undefined
      if (
        data &&
        typeof data === 'object' &&
        'type' in data &&
        data.type === 'pushsubscriptionchange'
      ) {
        void refreshPushState()
      }
    }

    navigator.serviceWorker.addEventListener('message', handleMessage)
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleMessage)
    }
  }, [supportsDeviceNotifications, refreshPushState])

  // Subscribes this browser and saves the subscription. Throws a translated message on
  // failure and sets no state, so the silent auto-subscribe below can call it from an effect.
  const registerPushSubscription = useCallback(async () => {
    const registration = await getServiceWorkerRegistration()
    if (!registration) {
      throw new PushSetupError(t('settings:notifications.device.errors.swNotReady'))
    }

    let subscription = await registration.pushManager.getSubscription()
    if (!subscription) {
      const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY
      if (!vapidPublicKey) {
        throw new PushSetupError(t('settings:notifications.device.errors.notConfigured'))
      }

      try {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
        })
      } catch (subscribeError) {
        if (subscribeError instanceof Error) {
          if (subscribeError.name === 'NotAllowedError') {
            throw new PushSetupError(t('settings:notifications.device.errors.permissionDenied'))
          } else if (subscribeError.name === 'AbortError') {
            throw new PushSetupError(t('settings:notifications.device.errors.aborted'))
          } else if (subscribeError.name === 'NotSupportedError') {
            throw new PushSetupError(
              isLikelyInAppBrowser
                ? t('settings:notifications.device.errors.inAppBrowser')
                : isTelegramMiniApp
                  ? t('settings:notifications.device.errors.telegramMiniApp')
                  : t('settings:notifications.device.errors.notSupported')
            )
          }
        }
        throw subscribeError
      }
    }

    const payload = normaliseSubscriptionJSON(subscription)
    if (!payload) {
      throw new PushSetupError(t('settings:notifications.device.errors.serializationFailed'))
    }

    if (!payload.keys.p256dh || !payload.keys.auth) {
      throw new PushSetupError(t('settings:notifications.device.errors.keysIncomplete'))
    }

    try {
      await upsertPushSubscription({
        endpoint: payload.endpoint,
        keys: payload.keys,
        expiration_time: payload.expirationTime ?? undefined,
        content_encoding: 'aes128gcm',
      })
    } catch (apiError) {
      console.error('[notifications] Failed to save subscription to backend:', apiError)
      throw new PushSetupError(
        userErrorMessage(apiError, t('settings:notifications.device.errors.registrationFailed'))
      )
    }
  }, [t, isLikelyInAppBrowser, isTelegramMiniApp])

  const subscribeDevice = useCallback(async () => {
    if (!supportsDeviceNotifications) return
    setPushSyncing(true)
    setPushError(null)
    setPushStatus('checking')
    try {
      await registerPushSubscription()
      setPushStatus('enabled')
      setPushError(null)
    } catch (error) {
      console.error('[notifications] Failed to enable push notifications:', error)
      const message = pushErrorMessage(
        error,
        t('settings:notifications.device.errors.enableFailed')
      )
      setPushError(message)
      setPushStatus('error')
    } finally {
      setPushSyncing(false)
      await refreshPushState()
    }
  }, [supportsDeviceNotifications, registerPushSubscription, refreshPushState, t])

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported')
      setPushStatus('error')
      setPushError(t('settings:notifications.device.errors.notSupported'))
      return
    }
    try {
      setRequestingPermission(true)
      const result = await Notification.requestPermission()
      setPermission(result)
      if (result === 'granted') {
        await subscribeDevice()
      }
    } catch (error) {
      setPermission('denied')
      setPushError(
        pushErrorMessage(error, t('settings:notifications.device.errors.permissionRequestFailed'))
      )
    } finally {
      setRequestingPermission(false)
    }
  }, [subscribeDevice, t])

  const unsubscribeDevice = useCallback(async () => {
    if (!supportsDeviceNotifications) return
    setPushSyncing(true)
    setPushError(null)
    try {
      const registration = await getServiceWorkerRegistration()
      if (!registration)
        throw new PushSetupError(t('settings:notifications.device.errors.swNotReadySimple'))

      const subscription = await registration.pushManager.getSubscription()
      if (subscription) {
        try {
          await deletePushSubscription({ endpoint: subscription.endpoint })
        } catch (apiError) {
          console.warn('[notifications] Failed to delete subscription from backend:', apiError)
        }

        try {
          const unsubscribed = await subscription.unsubscribe()
          if (!unsubscribed) {
            console.warn('[notifications] PushManager.unsubscribe() returned false')
          }
        } catch (unsubError) {
          console.error('[notifications] Failed to unsubscribe:', unsubError)
          throw new PushSetupError(t('settings:notifications.device.errors.unsubscriptionFailed'))
        }
      }
      setPushStatus('disabled')
      setPushError(null)
    } catch (error) {
      setPushError(pushErrorMessage(error, t('settings:notifications.device.errors.disableFailed')))
      setPushStatus('error')
    } finally {
      setPushSyncing(false)
      await refreshPushState()
    }
  }, [supportsDeviceNotifications, refreshPushState, t])

  // Auto-subscribe when permission is granted but push is not enabled. Silent: failures
  // are logged, not shown.
  useEffect(() => {
    if (!supportsDeviceNotifications) return
    if (permission !== 'granted') return
    if (pushStatus === 'enabled') return
    void registerPushSubscription()
      .then(
        () => {
          setPushStatus('enabled')
          setPushError(null)
        },
        (error: unknown) => {
          console.warn('[notifications] Failed to silently subscribe for push notifications', error)
        }
      )
      // Both outcomes are handled above, so this always runs, like `finally`.
      .then(() => refreshPushState())
  }, [
    supportsDeviceNotifications,
    permission,
    pushStatus,
    registerPushSubscription,
    refreshPushState,
  ])

  return {
    permission,
    requestingPermission,
    supportsDeviceNotifications,
    pushStatus,
    pushSyncing,
    pushError,
    isLikelyInAppBrowser,
    isTelegramMiniApp,
    requestPermission,
    subscribeDevice,
    unsubscribeDevice,
  }
}
