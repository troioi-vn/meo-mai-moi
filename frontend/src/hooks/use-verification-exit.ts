import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { authDestination, currentDestination, withDestination } from '@/lib/auth-destination'

export function useVerificationExit(standalone = false) {
  const { logout, isAuthenticated, isLoading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const onboarding = new URLSearchParams(location.search).has('onboarding')
  const busy = pending || (standalone && isLoading)

  async function exit(route: '/login' | '/register', onSuccess?: () => void) {
    if (busy) return
    setPending(true)
    setFailed(false)
    try {
      // Registration can return the prompt before the profile has loaded.
      if (!standalone || isAuthenticated) await logout()
    } catch {
      setFailed(true)
      setPending(false)
      return
    }

    const destination = standalone ? authDestination(location.search) : currentDestination(location)
    onSuccess?.()
    if (onboarding) {
      const params = new URLSearchParams({ telegram_restart: 'email', redirect: destination })
      void navigate('/login?' + params.toString(), { replace: true })
    } else {
      void navigate(withDestination(route, destination))
    }
  }

  return { busy, failed, onboarding, exit }
}
