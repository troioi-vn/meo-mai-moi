import { screen, waitFor, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vite-plus/test'
import { renderWithRouter, userEvent } from '@/testing'
import RegisterPage from './RegisterPage'
import { server } from '@/testing/mocks/server'
import { HttpResponse, http } from 'msw'

const navigate = vi.fn()

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...(actual as object),
    useNavigate: () => navigate,
  }
})

vi.mock('sonner', async () => {
  const actual = await vi.importActual('sonner')
  return {
    ...(actual as object),
    toast: {
      success: vi.fn(),
    },
  }
})

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    server.use(
      http.get('http://localhost:3000/api/settings/public', () => {
        return HttpResponse.json({
          data: {},
        })
      })
    )
  })

  it('renders the register page correctly in open registration mode', async () => {
    renderWithRouter(<RegisterPage />, { route: '/register' })

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /create account/i })).toBeInTheDocument()
      expect(screen.getByText(/anyone can join our community/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/name/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument()
    })
  })

  it('shows the Google login button on the register page', async () => {
    renderWithRouter(<RegisterPage />, { route: '/register' })

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /continue with google/i })).toBeInTheDocument()
    })

    expect(screen.getByRole('link', { name: /continue with google/i })).toHaveAttribute(
      'href',
      '/auth/google/redirect'
    )
  })

  it('starts a Telegram browser handshake from the register page', async () => {
    const telegramWindow = {
      closed: false,
      close: vi.fn(),
      location: { href: '' },
      opener: window,
    }
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(telegramWindow as unknown as Window)
    server.use(
      http.get('http://localhost:3000/api/settings/public', () => {
        return HttpResponse.json({
          data: { telegram_bot_username: 'api_test_bot' },
        })
      }),
      http.post('http://localhost:3000/api/auth/telegram/handshake', () => {
        return HttpResponse.json({
          data: {
            nonce: 'register-nonce',
            expires_in: 300,
            deep_link: 'https://t.me/api_test_bot?start=hs_register-nonce',
          },
        })
      })
    )

    renderWithRouter(<RegisterPage />, { route: '/register?redirect=/account' })
    const telegramButton = await screen.findByTestId('telegram-login-button')
    expect(telegramButton).toHaveAccessibleName(/continue with telegram/i)

    await waitFor(() => {
      expect(telegramButton).toBeEnabled()
    })
    fireEvent.click(telegramButton)

    await waitFor(() => {
      expect(screen.getByText('Check Telegram to continue.')).toBeInTheDocument()
    })
    expect(telegramWindow.location.href).toBe('https://t.me/api_test_bot?start=hs_register-nonce')
    openSpy.mockRestore()
  })

  it('registers a new user and shows email verification prompt', async () => {
    renderWithRouter(<RegisterPage />, { route: '/register' })
    const user = userEvent.setup()

    // Wait for the page to load
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /create account/i })).toBeInTheDocument()
    })

    await user.type(screen.getByLabelText(/name/i), 'New User')
    await user.type(screen.getByLabelText(/email/i), 'newuser@example.com')
    await user.type(screen.getByLabelText(/^Password$/i), 'password123')
    await user.type(screen.getByLabelText(/confirm password/i), 'password123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    // Should show email verification prompt instead of navigating
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /verify your email/i })).toBeInTheDocument()
      expect(screen.getByText(/we have sent you verification email/i)).toBeInTheDocument()
    })

    // Should not navigate to login
    expect(navigate).not.toHaveBeenCalledWith('/login')
  })

  it('shows appropriate message when email sending fails', async () => {
    renderWithRouter(<RegisterPage />, { route: '/register' })
    const user = userEvent.setup()

    // Wait for the page to load
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /create account/i })).toBeInTheDocument()
    })

    await user.type(screen.getByLabelText(/name/i), 'New User')
    await user.type(screen.getByLabelText(/email/i), 'no-email@example.com') // This triggers email send failure
    await user.type(screen.getByLabelText(/^Password$/i), 'password123')
    await user.type(screen.getByLabelText(/confirm password/i), 'password123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    // Should show email verification prompt with failure message
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /verify your email/i })).toBeInTheDocument()
      expect(screen.getByText(/unable to send verification email/i)).toBeInTheDocument()
      expect(screen.getByText(/hopefully admins are working on it/i)).toBeInTheDocument()
    })
  })

  it('clears verification prompt and shows registration form when "Use another email" is clicked', async () => {
    renderWithRouter(<RegisterPage />, { route: '/register' })
    const user = userEvent.setup()

    // Wait for the page to load
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /create account/i })).toBeInTheDocument()
    })

    // Create an account.
    await user.type(screen.getByLabelText(/name/i), 'Test User')
    await user.type(screen.getByLabelText(/email/i), 'test@example.com')
    await user.type(screen.getByLabelText(/^Password$/i), 'password123')
    await user.type(screen.getByLabelText(/confirm password/i), 'password123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    // Should show email verification prompt
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /verify your email/i })).toBeInTheDocument()
    })

    // Click "Use another email" button to open the confirmation dialog
    const triggerButton = screen.getByRole('button', {
      name: /use another email/i,
    })
    fireEvent.click(triggerButton)

    // Wait for alertdialog to appear
    await waitFor(() => {
      expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    })

    // Click the action button inside the dialog
    const actionButton = screen.getByRole('button', {
      name: /use another email/i,
    })
    fireEvent.click(actionButton)

    // Should navigate back to register page and show registration form
    // The logout will set user to null, which triggers the useEffect to clear registrationResponse
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /create account/i })).toBeInTheDocument()
      expect(screen.getByLabelText(/name/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
      // Verification prompt should be gone
      expect(screen.queryByRole('heading', { name: /verify your email/i })).not.toBeInTheDocument()
    })

    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/register')
    })
  })
})
