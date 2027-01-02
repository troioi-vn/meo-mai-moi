import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vite-plus/test'
import { renderWithRouter } from '@/testing'
import { act } from '@testing-library/react'
import { __setDeferredPromptForTests } from '@/lib/pwa-install-prompt'
import { UserMenu } from './UserMenu'
import { mockUser } from '@/testing/mocks/data/user'
import { useAuth } from '@/hooks/use-auth'

vi.mock('@/hooks/use-auth')
const mockSetTheme = vi.fn()
const mockThemeState = {
  setTheme: mockSetTheme,
  theme: 'light' as 'light' | 'dark' | 'system',
  resolvedTheme: 'light' as 'light' | 'dark',
}

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => mockThemeState,
}))

// Mock the default avatar import
vi.mock('@/assets/images/default-avatar.webp', () => ({
  default: 'default-avatar.webp',
}))

describe('UserMenu', () => {
  const mockLogout = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockThemeState.theme = 'light'
    mockThemeState.resolvedTheme = 'light'
    vi.mocked(useAuth).mockReturnValue({
      user: mockUser,
      isAuthenticated: true,
      login: vi.fn(),
      logout: mockLogout,
      register: vi.fn(),
      isLoading: false,
      loadUser: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn(),
      status: 'authenticated',
      isRecovering: false,
      isSessionFromCache: false,
    })
  })

  it('renders user avatar with correct fallback initials', () => {
    renderWithRouter(<UserMenu />)

    // Since the avatar image might not load in tests, check for fallback
    const fallback = screen.getByText('TU')
    expect(fallback).toBeInTheDocument()
  })

  it('renders complex emoji initials correctly', () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { ...mockUser, name: '👨‍👩‍👧‍👦 Smith', avatar_url: undefined },
      isAuthenticated: true,
      login: vi.fn(),
      logout: mockLogout,
      register: vi.fn(),
      isLoading: false,
      loadUser: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn(),
      status: 'authenticated',
      isRecovering: false,
      isSessionFromCache: false,
    })

    renderWithRouter(<UserMenu />)

    expect(screen.getByText('👨‍👩‍👧‍👦S')).toBeInTheDocument()
  })

  it('shows user initials as fallback when avatar fails to load', () => {
    // Mock a user without avatar_url
    vi.mocked(useAuth).mockReturnValue({
      user: { ...mockUser, avatar_url: undefined },
      isAuthenticated: true,
      login: vi.fn(),
      logout: mockLogout,
      register: vi.fn(),
      isLoading: false,
      loadUser: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn(),
      status: 'authenticated',
      isRecovering: false,
      isSessionFromCache: false,
    })

    renderWithRouter(<UserMenu />)

    const fallback = screen.getByText('TU')
    expect(fallback).toBeInTheDocument()
  })

  it('opens dropdown menu when avatar is clicked', async () => {
    const user = userEvent.setup()
    renderWithRouter(<UserMenu />)

    // Find the dropdown trigger by its aria attributes
    const avatar = document.querySelector('[aria-haspopup="menu"]')
    expect(avatar).toBeInTheDocument()

    if (!avatar) {
      throw new Error('Avatar dropdown trigger not found')
    }

    await user.click(avatar)

    expect(document.querySelector('a[href="/settings/account"]')).toBeInTheDocument()
    expect(document.querySelector('[role="menuitem"]:not([href])')).toBeInTheDocument()
  })

  it('has correct navigation links in the menu', async () => {
    const user = userEvent.setup()
    renderWithRouter(<UserMenu />)

    const avatar = document.querySelector('[aria-haspopup="menu"]')
    expect(avatar).toBeInTheDocument()

    if (!avatar) {
      throw new Error('Avatar dropdown trigger not found')
    }

    await user.click(avatar)

    const settingsLink = document.querySelector('a[href="/settings/account"]')
    const developerLink = document.querySelector('a[href="/developer"]')
    const helperProfilesLink = document.querySelector('a[href="/helper"]')
    const groupsLink = document.querySelector('a[href="/groups"]')

    expect(settingsLink).toHaveAttribute('href', '/settings/account')
    expect(developerLink).toHaveAttribute('href', '/developer')
    expect(helperProfilesLink).toHaveAttribute('href', '/helper')
    expect(groupsLink).toHaveAttribute('href', '/groups')
    // Both live in the main navigation.
    expect(document.querySelector('a[href="/finance"]')).not.toBeInTheDocument()
    expect(document.querySelector('a[href="/habits"]')).not.toBeInTheDocument()
  })

  it('calls logout function when logout is clicked and confirmed', async () => {
    const user = userEvent.setup()
    mockLogout.mockResolvedValue(undefined)

    renderWithRouter(<UserMenu />)

    const avatar = document.querySelector('[aria-haspopup="menu"]')
    expect(avatar).toBeInTheDocument()

    if (!avatar) {
      throw new Error('Avatar dropdown trigger not found')
    }

    await user.click(avatar)

    const logoutButton = document.querySelector('[role="menuitem"]:not([href])')
    expect(logoutButton).toBeInTheDocument()
    if (!(logoutButton instanceof HTMLElement)) throw new Error('Logout button not found')
    await user.click(logoutButton)

    // Confirmation dialog should appear
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()

    // Click the confirm button in the dialog
    const confirmButton = document.querySelector('[data-slot="alert-dialog-action"]')
    expect(confirmButton).toBeInTheDocument()
    if (!(confirmButton instanceof HTMLElement)) throw new Error('Confirm button not found')
    await user.click(confirmButton)

    expect(mockLogout).toHaveBeenCalledTimes(1)
  })

  it('does not logout when cancel is clicked in confirmation dialog', async () => {
    const user = userEvent.setup()
    mockLogout.mockResolvedValue(undefined)

    renderWithRouter(<UserMenu />)

    const avatar = document.querySelector('[aria-haspopup="menu"]')
    expect(avatar).toBeInTheDocument()

    if (!avatar) {
      throw new Error('Avatar dropdown trigger not found')
    }

    await user.click(avatar)

    const logoutButton = document.querySelector('[role="menuitem"]:not([href])')
    expect(logoutButton).toBeInTheDocument()
    if (!(logoutButton instanceof HTMLElement)) throw new Error('Logout button not found')
    await user.click(logoutButton)

    // Confirmation dialog should appear
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()

    // Click the cancel button
    const cancelButton = document.querySelector('[data-slot="alert-dialog-cancel"]')
    expect(cancelButton).toBeInTheDocument()
    if (!(cancelButton instanceof HTMLElement)) throw new Error('Cancel button not found')
    await user.click(cancelButton)

    expect(mockLogout).not.toHaveBeenCalled()
  })

  it('shows theme toggle switch and updates the saved theme', async () => {
    const user = userEvent.setup()
    mockThemeState.theme = 'system'
    mockThemeState.resolvedTheme = 'dark'
    renderWithRouter(<UserMenu />)

    const avatar = document.querySelector('[aria-haspopup="menu"]')
    expect(avatar).toBeInTheDocument()

    if (!avatar) {
      throw new Error('Avatar dropdown trigger not found')
    }

    await user.click(avatar)

    const themeSwitch = screen.getByRole('menuitemcheckbox', { name: 'Dark theme' })
    expect(themeSwitch).toBeInTheDocument()
    expect(themeSwitch).toHaveAttribute('data-state', 'checked')

    await user.click(themeSwitch)

    expect(mockSetTheme).toHaveBeenCalledWith('light')
  })

  it('does not show a manual install item for desktop Chromium', async () => {
    const user = userEvent.setup()

    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      maxTouchPoints: 0,
    })

    renderWithRouter(<UserMenu />)

    const avatar = document.querySelector('[aria-haspopup="menu"]')
    expect(avatar).toBeInTheDocument()

    if (!avatar) {
      throw new Error('Avatar dropdown trigger not found')
    }

    await user.click(avatar)

    expect(screen.queryByText('Add to Home Screen')).not.toBeInTheDocument()

    vi.unstubAllGlobals()
  })

  it('offers Install app in the account menu and invokes the native prompt', async () => {
    const user = userEvent.setup()
    const prompt = vi.fn().mockResolvedValue(undefined)
    renderWithRouter(<UserMenu />)
    act(() => {
      __setDeferredPromptForTests({
        prompt,
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      } as unknown as import('@/lib/pwa-install-prompt').BeforeInstallPromptEvent)
    })
    await user.click(document.querySelector('[aria-haspopup="menu"]')!)
    await user.click(screen.getByRole('menuitem', { name: 'Install app' }))
    expect(prompt).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menuitem', { name: 'Install app' })).not.toBeInTheDocument()
  })

  it('shows iOS install instructions from user menu without deferred prompt', async () => {
    const user = userEvent.setup()

    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      maxTouchPoints: 5,
    })
    vi.stubGlobal('innerWidth', 375)

    renderWithRouter(<UserMenu />)

    const avatar = document.querySelector('[aria-haspopup="menu"]')
    expect(avatar).toBeInTheDocument()

    if (!avatar) {
      throw new Error('Avatar dropdown trigger not found')
    }

    await user.click(avatar)

    const installHelp = screen.getByText('Add to Home Screen')
    expect(installHelp).toBeInTheDocument()
    await user.click(installHelp)

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Add Meo Mai Moi to Home Screen')).toBeInTheDocument()

    await user.click(screen.getByText('Done'))

    await user.click(avatar)
    expect(screen.getByText('Add to Home Screen')).toBeInTheDocument()

    vi.unstubAllGlobals()
  })

  it('can be opened from the keyboard', async () => {
    const user = userEvent.setup()
    renderWithRouter(<UserMenu />)

    await user.tab()
    expect(screen.getByRole('button', { name: 'Account menu' })).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('switches the theme from the keyboard and stays open', async () => {
    const user = userEvent.setup()
    renderWithRouter(<UserMenu />)

    await user.tab()
    await user.keyboard('{Enter}')
    const theme = screen.getByRole('menuitemcheckbox', { name: 'Dark theme' })
    // End moves to "Log out", and the theme is the item above it.
    await user.keyboard('{End}{ArrowUp}')
    expect(theme).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(mockSetTheme).toHaveBeenCalledWith('dark')
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('handles user without name gracefully', () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { ...mockUser, name: '' },
      isAuthenticated: true,
      login: vi.fn(),
      logout: mockLogout,
      register: vi.fn(),
      isLoading: false,
      loadUser: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn(),
      status: 'authenticated',
      isRecovering: false,
      isSessionFromCache: false,
    })

    renderWithRouter(<UserMenu />)

    // Should not crash and avatar should still render
    const avatar = document.querySelector('[aria-haspopup="menu"]')
    expect(avatar).toBeInTheDocument()
  })

  it('shows premium badge when user has premium role', () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { ...mockUser, roles: ['premium'] },
      isAuthenticated: true,
      login: vi.fn(),
      logout: mockLogout,
      register: vi.fn(),
      isLoading: false,
      loadUser: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn(),
      status: 'authenticated',
      isRecovering: false,
      isSessionFromCache: false,
    })

    renderWithRouter(<UserMenu />)

    expect(screen.getByLabelText(/premium user/i)).toBeInTheDocument()
  })

  it('does not show premium badge for non-premium user', () => {
    renderWithRouter(<UserMenu />)

    expect(screen.queryByLabelText(/premium user/i)).not.toBeInTheDocument()
  })

  it('handles logout error gracefully', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {
      /* empty */
    })
    const user = userEvent.setup()
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
      // Mock console.error for testing
    })
    mockLogout.mockRejectedValue(new Error('Logout failed'))

    renderWithRouter(<UserMenu />)

    const avatar = document.querySelector('[aria-haspopup="menu"]')
    expect(avatar).toBeInTheDocument()

    if (!avatar) {
      throw new Error('Avatar dropdown trigger not found')
    }

    await user.click(avatar)

    const logoutButton = document.querySelector('[role="menuitem"]:not([href])')
    expect(logoutButton).toBeInTheDocument()
    if (!(logoutButton instanceof HTMLElement)) throw new Error('Logout button not found')
    await user.click(logoutButton)

    // Confirmation dialog should appear
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()

    // Click the confirm button in the dialog
    const confirmButton = document.querySelector('[data-slot="alert-dialog-action"]')
    expect(confirmButton).toBeInTheDocument()
    if (!(confirmButton instanceof HTMLElement)) throw new Error('Confirm button not found')
    await user.click(confirmButton)

    expect(mockLogout).toHaveBeenCalledTimes(1)
    expect(consoleErrorSpy).toHaveBeenCalledWith('Logout error:', expect.any(Error))

    consoleErrorSpy.mockRestore()
    vi.restoreAllMocks()
  })
})
