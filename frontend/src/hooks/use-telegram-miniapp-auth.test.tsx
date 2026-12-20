import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { AuthContextType } from '@/contexts/auth-context'

const { mockApiPost, mockCsrf } = vi.hoisted(() => ({
  mockApiPost: vi.fn(),
  mockCsrf: vi.fn(),
}))

vi.mock('@/api/axios', () => ({
  api: mockApiPost,
  csrf: mockCsrf,
}))

vi.mock('@/hooks/use-auth', () => ({
  useAuth: vi.fn(),
}))

vi.mock('@/lib/i18n-toast', () => ({ toast: { raw: { error: vi.fn() } } }))
import { toast } from '@/lib/i18n-toast'
import { useAuth } from '@/hooks/use-auth'
import { useTelegramMiniAppAuth } from './use-telegram-miniapp-auth'

describe('useTelegramMiniAppAuth', () => {
  const mockLoadUser = vi.fn()
  let authMock: AuthContextType

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
    window.Telegram = undefined

    authMock = {
      user: null,
      status: 'authenticated',
      isAuthenticated: true,
      isLoading: false,
      isRecovering: false,
      isSessionFromCache: false,
      loadUser: mockLoadUser,
      register: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn(),
    }

    vi.mocked(useAuth).mockReturnValue(authMock)

    mockCsrf.mockResolvedValue(undefined)
    mockApiPost.mockResolvedValue({ success: true })

    window.history.pushState({}, '', '/?tg_token=token-from-telegram')
  })

  afterEach(() => {
    vi.useRealTimers()
    window.Telegram = undefined
  })

  it('ignores obsolete token links instead of switching the current account', () => {
    renderHook(() => useTelegramMiniAppAuth())
    expect(mockApiPost).not.toHaveBeenCalled()
    expect(mockLoadUser).not.toHaveBeenCalled()
  })

  it('posts the signed proof and bot choice after CSRF setup', async () => {
    vi.mocked(useAuth).mockReturnValue({ ...authMock, isAuthenticated: false })
    window.Telegram = { WebApp: { initData: 'signed', ready: vi.fn(), expand: vi.fn() } }
    const onOnboarding = vi.fn()
    mockApiPost.mockResolvedValueOnce({ onboarding: 'visit' })
    renderHook(() =>
      useTelegramMiniAppAuth({ botChoice: 'choice', destination: '/pets/7', onOnboarding })
    )
    await waitFor(() => {
      expect(onOnboarding).toHaveBeenCalledWith('visit', '/pets/7')
    })
    expect(mockCsrf).toHaveBeenCalledBefore(mockApiPost)
    expect(mockApiPost).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/auth/telegram/miniapp',
        data: { init_data: 'signed', bot_choice: 'choice', redirect_path: '/pets/7' },
      })
    )
  })

  it('shows the localized conflict without loading another account', async () => {
    vi.mocked(useAuth).mockReturnValue({ ...authMock, isAuthenticated: false })
    window.Telegram = { WebApp: { initData: 'signed', ready: vi.fn(), expand: vi.fn() } }
    const message = 'Telegram conflict'
    mockApiPost.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 409, data: { message } },
    })
    renderHook(() => useTelegramMiniAppAuth())
    await waitFor(() => {
      expect(toast.raw.error).toHaveBeenCalledWith(message)
    })
    expect(mockLoadUser).not.toHaveBeenCalled()
  })

  it('notifies the Telegram host only once while polling for delayed initData', () => {
    vi.useFakeTimers()
    const ready = vi.fn()
    const expand = vi.fn()
    window.Telegram = {
      WebApp: {
        initData: '',
        ready,
        expand,
      },
    }
    window.history.pushState({}, '', '/')

    renderHook(() => useTelegramMiniAppAuth({ autoAuthenticate: false }))

    expect(ready).toHaveBeenCalledTimes(1)
    expect(expand).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(1000)

    expect(ready).toHaveBeenCalledTimes(1)
    expect(expand).toHaveBeenCalledTimes(1)
  })
})
