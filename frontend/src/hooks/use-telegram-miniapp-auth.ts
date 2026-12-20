import { isAxiosError } from 'axios'
import { toast } from '@/lib/i18n-toast'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, csrf } from '@/api/axios'
import { useAuth } from '@/hooks/use-auth'

interface TelegramMiniAppAuthOptions {
  autoAuthenticate?: boolean
}

const TG_LOGOUT_FLAG = 'telegram_auth_disabled'

export function useTelegramMiniAppAuth(options: TelegramMiniAppAuthOptions = {}) {
  const { autoAuthenticate = true } = options
  const { isAuthenticated, isLoading, loadUser } = useAuth()
  const attemptedRef = useRef<string | null>(null)
  const telegramHostNotifiedRef = useRef(false)
  const [isAuthenticating, setIsAuthenticating] = useState(false)

  const [telegramContext, setTelegramContext] = useState<{
    isTelegramMiniApp: boolean
    initData: string
  }>({
    isTelegramMiniApp: false,
    initData: '',
  })

  const isTelegramMiniApp = telegramContext.isTelegramMiniApp
  const initData = telegramContext.initData
  const canAuthenticateWithTelegram = initData.length > 0

  // Detect Telegram WebApp context and poll for delayed initData
  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    const syncTelegramContext = (): boolean => {
      const tg = window.Telegram?.WebApp
      if (!tg) {
        return false
      }

      const nextInitData = tg.initData.trim()

      setTelegramContext((prev) => {
        if (prev.isTelegramMiniApp && prev.initData === nextInitData) {
          return prev
        }

        return {
          isTelegramMiniApp: true,
          initData: nextInitData,
        }
      })

      if (!telegramHostNotifiedRef.current) {
        telegramHostNotifiedRef.current = true
        try {
          tg.ready()
          tg.expand()
        } catch {
          // noop
        }
      }

      return nextInitData.length > 0
    }

    if (syncTelegramContext()) {
      return
    }

    let attempts = 0
    const maxAttempts = 100
    const intervalId = window.setInterval(() => {
      attempts += 1
      const foundInitData = syncTelegramContext()
      if (foundInitData || attempts >= maxAttempts) {
        window.clearInterval(intervalId)
      }
    }, 200)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [])

  // Authenticate via initData (standard Mini App flow)
  const authenticateWithTelegram = useCallback(async (): Promise<boolean> => {
    if (isLoading || isAuthenticated) {
      return false
    }

    const runtimeInitData = window.Telegram?.WebApp?.initData.trim() ?? ''
    const initDataToUse = initData || runtimeInitData

    if (initDataToUse.length === 0) {
      return false
    }

    setIsAuthenticating(true)

    try {
      await csrf()

      await api.post('/auth/telegram/miniapp', {
        init_data: initDataToUse,
      })

      await loadUser()
      return true
    } catch (error) {
      if (isAxiosError<{ message: string }>(error) && error.response?.status === 409) {
        toast.raw.error(error.response.data.message)
      } else {
        console.warn('Telegram Mini App auth failed', error)
      }
      return false
    } finally {
      setIsAuthenticating(false)
    }
  }, [initData, isAuthenticated, isLoading, loadUser])

  // Mark that the user explicitly logged out — prevents auto-auth re-login loop
  const disableAutoAuth = useCallback(() => {
    try {
      sessionStorage.setItem(TG_LOGOUT_FLAG, '1')
    } catch {
      // noop (private browsing)
    }
  }, [])

  useEffect(() => {
    if (!autoAuthenticate || isLoading) {
      return
    }

    // Skip auto-auth if user explicitly logged out in this session
    try {
      if (sessionStorage.getItem(TG_LOGOUT_FLAG)) {
        return
      }
    } catch {
      // noop
    }

    if (isAuthenticated) {
      return
    }

    if (initData.length > 0 && attemptedRef.current !== initData) {
      attemptedRef.current = initData
      void authenticateWithTelegram()
    }
  }, [authenticateWithTelegram, autoAuthenticate, initData, isAuthenticated, isLoading])

  return {
    isTelegramMiniApp,
    canAuthenticateWithTelegram,
    isAuthenticating,
    authenticateWithTelegram,
    disableAutoAuth,
  }
}
