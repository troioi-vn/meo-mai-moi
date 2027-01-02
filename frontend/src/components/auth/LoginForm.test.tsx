import { screen, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vite-plus/test'
import { renderWithRouter, userEvent } from '@/testing'
import { LoginForm } from './LoginForm'
import { http, HttpResponse } from 'msw'
import { server } from '@/testing/mocks/server'

describe('LoginForm', () => {
  let user: ReturnType<typeof userEvent.setup>
  let csrfRequestCount = 0

  beforeEach(() => {
    vi.unstubAllEnvs()
    user = userEvent.setup()
    csrfRequestCount = 0
    server.use(
      http.get('http://localhost:3000/sanctum/csrf-cookie', () => {
        csrfRequestCount += 1
        return new HttpResponse(null, { status: 204 })
      }),
      http.post('http://localhost:3000/login', () => {
        return HttpResponse.json({
          data: {
            user: {
              id: 1,
              name: 'Test User',
              email: 'test@example.com',
              email_verified_at: new Date().toISOString(),
            },
            two_factor: false,
          },
        })
      }),
      http.get('http://localhost:3000/api/users/me', () => {
        return HttpResponse.json({
          data: {
            id: 1,
            name: 'Test User',
            email: 'test@example.com',
            avatar_url: 'https://example.com/avatar.jpg',
          },
        })
      })
    )
  })

  const TestComponent = ({ text }: { text: string }) => <div>{text}</div>

  const fillAndSubmit = async () => {
    await user.type(screen.getByLabelText(/email/i), 'test@example.com')
    await user.type(screen.getByLabelText(/password/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))
  }

  it('renders the login form correctly', async () => {
    renderWithRouter(<LoginForm />)
    await waitFor(() => {
      expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/password/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument()
    })
  })

  it('shows the Google login button with default redirect', async () => {
    renderWithRouter(<LoginForm />)

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /continue with google/i })).toBeInTheDocument()
    })

    expect(screen.getByRole('link', { name: /continue with google/i })).toHaveAttribute(
      'href',
      '/auth/google/redirect'
    )
  })

  it('shows the Telegram login button immediately from env fallback while settings are still loading', async () => {
    vi.stubEnv('VITE_TELEGRAM_BOT_USERNAME', 'env_test_bot')
    server.use(
      http.get('http://localhost:3000/api/settings/public', async () => {
        await new Promise((resolve) => setTimeout(resolve, 200))
        return HttpResponse.json({
          data: {
            email_verification_required: true,
            telegram_bot_username: 'api_test_bot',
          },
        })
      })
    )

    renderWithRouter(<LoginForm />)

    const telegramButton = screen.getByRole('button', { name: /continue with telegram/i })
    expect(telegramButton).toBeInTheDocument()
    expect(telegramButton).not.toHaveAttribute('href')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /continue with telegram/i })).toBeInTheDocument()
    })
  })

  it('shows the Telegram login button from API settings without an env fallback', async () => {
    server.use(
      http.get('http://localhost:3000/api/settings/public', () => {
        return HttpResponse.json({
          data: {
            email_verification_required: true,
            telegram_bot_username: 'api_test_bot',
          },
        })
      })
    )

    renderWithRouter(<LoginForm />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /continue with telegram/i })).toBeInTheDocument()
    })
  })

  it('keeps the Telegram login button available from env fallback when settings request fails', async () => {
    vi.stubEnv('VITE_TELEGRAM_BOT_USERNAME', 'env_test_bot')
    server.use(
      http.get('http://localhost:3000/api/settings/public', () => {
        return HttpResponse.json({ message: 'settings unavailable' }, { status: 500 })
      })
    )

    renderWithRouter(<LoginForm />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /continue with telegram/i })).toBeInTheDocument()
    })
  })

  it('does not show the Telegram login button when the bot is unconfigured', async () => {
    vi.stubEnv('VITE_TELEGRAM_BOT_USERNAME', '')
    renderWithRouter(<LoginForm />)

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /continue with google/i })).toBeInTheDocument()
    })
    expect(screen.queryByTestId('telegram-login-button')).not.toBeInTheDocument()
  })

  it('starts a browser handshake and tells the user to check Telegram', async () => {
    let requestBody: unknown
    const telegramWindow = {
      closed: false,
      close: vi.fn(),
      location: { href: '' },
      opener: window,
    }
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(telegramWindow as unknown as Window)
    server.use(
      http.get('http://localhost:3000/api/settings/public', () => {
        return HttpResponse.json({ data: { telegram_bot_username: 'api_test_bot' } })
      }),
      http.post('http://localhost:3000/api/auth/telegram/handshake', async ({ request }) => {
        requestBody = await request.json()
        return HttpResponse.json({
          data: {
            nonce: 'login-nonce',
            expires_in: 300,
            deep_link: 'https://t.me/api_test_bot?start=hs_login-nonce',
          },
        })
      })
    )

    renderWithRouter(<LoginForm />, {
      initialEntries: ['/login?redirect=/account/pets'],
    })
    const button = await screen.findByTestId('telegram-login-button')
    await waitFor(() => {
      expect(button).toBeEnabled()
    })
    await user.click(button)

    expect(openSpy).toHaveBeenCalledWith('about:blank', '_blank')
    await waitFor(() => {
      expect(screen.getByText('Check Telegram to continue.')).toBeInTheDocument()
    })
    expect(screen.getByRole('link', { name: /reopen telegram/i })).toHaveAttribute(
      'href',
      'https://t.me/api_test_bot?start=hs_login-nonce'
    )
    expect(requestBody).toEqual({ locale: 'en', redirect_path: '/account/pets' })
    expect(telegramWindow.location.href).toBe('https://t.me/api_test_bot?start=hs_login-nonce')
    openSpy.mockRestore()
  })

  it('removes the Telegram button when handshake creation reports an unconfigured bot', async () => {
    const telegramWindow = {
      closed: false,
      close: vi.fn(),
      location: { href: '' },
      opener: window,
    }
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(telegramWindow as unknown as Window)
    server.use(
      http.get('http://localhost:3000/api/settings/public', () => {
        return HttpResponse.json({ data: { telegram_bot_username: 'stale_bot_setting' } })
      }),
      http.post('http://localhost:3000/api/auth/telegram/handshake', () => {
        return HttpResponse.json({ message: 'Telegram is unavailable.' }, { status: 503 })
      })
    )

    renderWithRouter(<LoginForm />)
    const button = await screen.findByTestId('telegram-login-button')
    await waitFor(() => {
      expect(button).toBeEnabled()
    })
    await user.click(button)

    await waitFor(() => {
      expect(screen.queryByTestId('telegram-login-button')).not.toBeInTheDocument()
    })
    expect(telegramWindow.close).toHaveBeenCalledOnce()
    openSpy.mockRestore()
  })

  it('includes redirect param on Google login button when provided', async () => {
    renderWithRouter(<LoginForm />, { initialEntries: ['/login?redirect=/account/pets'] })

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /continue with google/i })).toBeInTheDocument()
    })

    // The redirect param is URL-encoded
    expect(screen.getByRole('link', { name: /continue with google/i })).toHaveAttribute(
      'href',
      '/auth/google/redirect?redirect=%2Faccount%2Fpets'
    )
  })

  it('displays an initial error message when provided', async () => {
    renderWithRouter(<LoginForm initialErrorMessage="Email already exists" />)

    await waitFor(() => {
      expect(screen.getByTestId('login-error-message')).toHaveTextContent('Email already exists')
    })
  })

  it('allows the user to fill out the form', async () => {
    renderWithRouter(<LoginForm />)
    const emailInput = screen.getByLabelText(/email/i)

    await user.type(emailInput, 'test@example.com')
    expect((emailInput as HTMLInputElement).value).toBe('test@example.com')

    const passwordInput = screen.getByLabelText(/password/i)
    await user.type(passwordInput, 'password123')
    expect((passwordInput as HTMLInputElement).value).toBe('password123')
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

    renderWithRouter(<LoginForm />)

    await user.type(screen.getByLabelText(/email/i), 'fail@example.com')
    await user.type(screen.getByLabelText(/password/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    await waitFor(() => {
      // The error message is from i18n (auth:login.error)
      // In tests, i18n is auto-configured in setup.ts to use English
      const errorElement = screen.getByTestId('login-error-message')
      expect(errorElement).toBeInTheDocument()
      // Verify the translated string is present (i18n key: auth:login.error)
      expect(errorElement.textContent).toBeTruthy()
    })
    vi.restoreAllMocks()
  })

  it.each([
    [
      'rejected credentials',
      () =>
        HttpResponse.json(
          {
            success: false,
            data: null,
            message: 'Server validation text',
            error: 'Server validation text',
            errors: { email: ['Server validation text'] },
          },
          { status: 422 }
        ),
      /invalid email or password/i,
    ],
    ['a lost connection', () => HttpResponse.error(), /check your internet connection/i],
    [
      'too many attempts',
      () =>
        HttpResponse.json(
          {
            success: false,
            data: null,
            message: 'Server throttle text',
            error: 'Server throttle text',
          },
          { status: 429 }
        ),
      /too many attempts/i,
    ],
    [
      'a server error',
      () =>
        HttpResponse.json(
          {
            success: false,
            data: null,
            message: 'Server failure text',
            error: 'Server failure text',
          },
          { status: 500 }
        ),
      /something went wrong/i,
    ],
  ])('explains %s', async (_case, respond, message) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    server.use(http.post('http://localhost:3000/login', respond))

    renderWithRouter(<LoginForm />)
    await fillAndSubmit()

    expect(await screen.findByTestId('login-error-message')).toHaveTextContent(message)
    expect(screen.getByLabelText(/password/i)).toHaveValue('password123')
    consoleError.mockRestore()
  })

  it('redirects to / on successful login by default', async () => {
    renderWithRouter(<LoginForm />, {
      initialEntries: ['/login'],
      routes: [{ path: '/', element: <TestComponent text="Home Page" /> }],
    })

    await fillAndSubmit()

    await waitFor(() => {
      expect(screen.getByText('Home Page')).toBeInTheDocument()
    })
  })

  it('re-primes csrf after successful login', async () => {
    let profileRequestCount = 0
    server.use(
      http.get('http://localhost:3000/api/users/me', () => {
        profileRequestCount += 1
        return HttpResponse.json({
          data: {
            id: 1,
            name: 'Test User',
            email: 'test@example.com',
            avatar_url: 'https://example.com/avatar.jpg',
          },
        })
      })
    )

    renderWithRouter(<LoginForm />, {
      initialEntries: ['/login'],
      routes: [{ path: '/', element: <TestComponent text="Home Page" /> }],
    })

    await fillAndSubmit()

    await waitFor(() => {
      expect(screen.getByText('Home Page')).toBeInTheDocument()
    })

    await waitFor(() => {
      expect(profileRequestCount).toBe(1)
    })
    expect(csrfRequestCount).toBe(3)
  })

  it('keeps login successful if post-login csrf refresh fails', async () => {
    const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {
      /* empty */
    })
    let profileRequestCount = 0

    server.use(
      http.get('http://localhost:3000/sanctum/csrf-cookie', () => {
        csrfRequestCount += 1
        if (csrfRequestCount === 2) {
          return HttpResponse.json({ message: 'csrf unavailable' }, { status: 503 })
        }
        return new HttpResponse(null, { status: 204 })
      }),
      http.get('http://localhost:3000/api/users/me', () => {
        profileRequestCount += 1
        return HttpResponse.json({
          data: {
            id: 1,
            name: 'Test User',
            email: 'test@example.com',
            avatar_url: 'https://example.com/avatar.jpg',
          },
        })
      })
    )

    renderWithRouter(<LoginForm />, {
      initialEntries: ['/login'],
      routes: [{ path: '/', element: <TestComponent text="Home Page" /> }],
    })

    await fillAndSubmit()

    await waitFor(() => {
      expect(screen.getByText('Home Page')).toBeInTheDocument()
    })

    await waitFor(() => {
      expect(profileRequestCount).toBe(1)
    })
    expect(csrfRequestCount).toBe(3)
    expect(consoleWarnSpy).toHaveBeenCalled()
    consoleWarnSpy.mockRestore()
  })

  it('redirects to the provided relative path on successful login', async () => {
    renderWithRouter(<LoginForm />, {
      initialEntries: ['/login?redirect=/custom-path'],
      routes: [{ path: '/custom-path', element: <TestComponent text="Custom Page" /> }],
    })

    await fillAndSubmit()

    await waitFor(() => {
      expect(screen.getByText('Custom Page')).toBeInTheDocument()
    })
  })

  it('redirects to default path if redirect param is an absolute URL', async () => {
    renderWithRouter(<LoginForm />, {
      initialEntries: ['/login?redirect=http://scam.com/malicious'],
      routes: [{ path: '/', element: <TestComponent text="Home Page" /> }],
    })

    await fillAndSubmit()

    await waitFor(() => {
      expect(screen.getByText('Home Page')).toBeInTheDocument()
    })
  })

  it('redirects to default path if redirect param starts with //', async () => {
    renderWithRouter(<LoginForm />, {
      initialEntries: ['/login?redirect=//scam.com/malicious'],
      routes: [{ path: '/', element: <TestComponent text="Home Page" /> }],
    })

    await fillAndSubmit()

    await waitFor(() => {
      expect(screen.getByText('Home Page')).toBeInTheDocument()
    })
  })

  it('shows email verification prompt for unverified users', async () => {
    server.use(
      http.post('http://localhost:3000/login', () => {
        return HttpResponse.json({
          data: {
            user: {
              id: 1,
              name: 'Test User',
              email: 'unverified@example.com',
              email_verified_at: null,
            },
            two_factor: false,
          },
        })
      })
    )

    renderWithRouter(<LoginForm />)

    await user.type(screen.getByLabelText(/email/i), 'unverified@example.com')
    await user.type(screen.getByLabelText(/password/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /verify your email/i })).toBeInTheDocument()
      // Message from i18n is "We've sent a verification link to your email"
      expect(screen.getByText(/we've sent a verification link to your email/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /back to sign in/i })).toBeInTheDocument()
    })
  })

  it('toggles password visibility', async () => {
    renderWithRouter(<LoginForm />)

    const passwordInput = screen.getByLabelText(/password/i)
    const toggleButton = passwordInput.parentElement?.querySelector('button[type="button"]')

    expect(passwordInput).toHaveAttribute('type', 'password')

    if (toggleButton) {
      await user.click(toggleButton)
      expect(passwordInput).toHaveAttribute('type', 'text')

      await user.click(toggleButton)
      expect(passwordInput).toHaveAttribute('type', 'password')
    }
  })
})
