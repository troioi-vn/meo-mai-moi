import { screen, waitFor, render } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vite-plus/test'
import { MemoryRouter } from 'react-router-dom'
import { renderWithRouter, userEvent } from '@/testing'
import LoginPage from './LoginPage'
import { TestAuthProvider } from '@/contexts/TestAuthProvider'
import { http, HttpResponse } from 'msw'
import { server } from '@/testing/mocks/server'

// Fix ESM mocking: define mockNavigate at top scope
let mockNavigate: ReturnType<typeof vi.fn>
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  }
})

describe('LoginPage', () => {
  beforeEach(() => {
    mockNavigate = vi.fn()
    // Mock email check endpoint
    server.use(
      http.post('http://localhost:3000/api/check-email', () => {
        return HttpResponse.json({
          data: {
            exists: true,
          },
        })
      })
    )
  })

  it('renders nothing while auth status is unknown', () => {
    render(
      <MemoryRouter>
        <TestAuthProvider mockValues={{ status: 'unknown' }}>
          <LoginPage />
        </TestAuthProvider>
      </MemoryRouter>
    )

    expect(screen.queryByRole('heading', { name: /^sign in$/i })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument()
  })

  it('renders nothing while auth status is recovering', () => {
    render(
      <MemoryRouter>
        <TestAuthProvider mockValues={{ status: 'recovering' }}>
          <LoginPage />
        </TestAuthProvider>
      </MemoryRouter>
    )

    expect(screen.queryByRole('heading', { name: /^sign in$/i })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument()
  })

  it('renders the login page correctly', async () => {
    renderWithRouter(<LoginPage />, {
      initialAuthState: { user: null, isLoading: false, isAuthenticated: false },
    })

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^sign in$/i })).toBeInTheDocument()
      expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/password/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument()
    })
  })

  it('logs in the user and navigates to / on success', async () => {
    server.use(
      http.post('http://localhost:8000/login', async ({ request }) => {
        const body = (await request.json()) as { email?: string; password?: string }
        if (body.email === 'test@example.com' && body.password === 'password123') {
          return HttpResponse.json({
            data: {
              access_token: 'mock-token',
              token_type: 'Bearer',
              email_verified: true,
            },
          })
        }
        return HttpResponse.json({ message: 'Invalid credentials' }, { status: 401 })
      })
    )
    server.use(
      http.get('http://localhost:3000/api/user', () => {
        return HttpResponse.json({
          id: 1,
          name: 'Test User',
          email: 'test@example.com',
          avatar_url: 'https://example.com/avatar.jpg',
        })
      })
    )
    renderWithRouter(<LoginPage />, {
      initialAuthState: { user: null, isLoading: false, isAuthenticated: false },
    })

    // Fill credentials and submit
    const emailInput = screen.getByLabelText(/email/i)
    const passwordInput = screen.getByLabelText(/password/i)
    await userEvent.type(emailInput, 'test@example.com')
    const loginButton = screen.getByRole('button', { name: /^sign in$/i })
    await userEvent.type(passwordInput, 'password123')
    await userEvent.click(loginButton)

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/', { replace: true })
    })
  })

  it('redirects authenticated users to /', async () => {
    renderWithRouter(<LoginPage />, {
      initialAuthState: {
        user: { id: 1, name: 'Test User', email: 'test@example.com' },
        isAuthenticated: true,
        isLoading: false,
      },
      route: '/login',
    })

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/', { replace: true })
    })
  })

  it('redirects authenticated users to the redirect query param when present', async () => {
    renderWithRouter(<LoginPage />, {
      initialAuthState: {
        user: {
          id: 1,
          name: 'Test User',
          email: 'test@example.com',
          email_verified_at: '2024-01-01',
        },
        isAuthenticated: true,
        isLoading: false,
      },
      route: '/login?redirect=%2Fsettings%2Fnotifications%3Funsubscribe%3D1',
    })

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/settings/notifications?unsubscribe=1', {
        replace: true,
      })
    })
  })

  it('shows Google login button', async () => {
    renderWithRouter(<LoginPage />, {
      initialAuthState: { user: null, isLoading: false, isAuthenticated: false },
    })

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /continue with google/i })).toBeInTheDocument()
    })
  })

  it('helps an existing user return to their usual sign-in method after a Google conflict', async () => {
    renderWithRouter(<LoginPage />, {
      initialAuthState: { user: null, isLoading: false, isAuthenticated: false },
      route: '/login?error=email_exists&redirect=%2Faccount%2Fpets',
    })

    expect(await screen.findByTestId('login-error-message')).toHaveTextContent(
      /usual sign-in method/i
    )
    expect(screen.getByTestId('google-login-button')).toHaveAttribute(
      'href',
      '/auth/google/redirect?redirect=%2Faccount%2Fpets'
    )
  })

  it('displays an error when query param is oauth_failed', async () => {
    renderWithRouter(<LoginPage />, {
      initialAuthState: { user: null, isLoading: false, isAuthenticated: false },
      route: '/login?error=oauth_failed',
    })

    await waitFor(() => {
      expect(screen.getByTestId('login-error-message')).toHaveTextContent(
        /sign-in failed/i // i18n key: auth:login.errors.oauth_failed
      )
    })
  })

  it('shows an error message on failed login', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {
      /* empty */
    })
    server.use(
      http.post('http://localhost:3000/login', () => {
        return HttpResponse.json({ message: 'Invalid credentials' }, { status: 401 })
      })
    )
    renderWithRouter(<LoginPage />, {
      initialAuthState: { user: null, isLoading: false, isAuthenticated: false },
    })

    // Fill credentials and submit
    await userEvent.type(screen.getByLabelText(/email/i), 'fail@example.com')
    await userEvent.type(screen.getByLabelText(/password/i), 'wrongpassword')
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }))

    await waitFor(async () => {
      // Error message is from i18n (auth:login.error)
      expect(await screen.findByTestId('login-error-message')).toBeInTheDocument()
    })
    vi.restoreAllMocks()
  })
})
