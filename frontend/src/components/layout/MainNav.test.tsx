import { beforeEach, describe, expect, it } from 'vite-plus/test'
import { screen, waitFor } from '@testing-library/react'
import { renderWithRouter } from '@/testing'
import MainNav from './MainNav'
import { server } from '@/testing/mocks/server'
import { HttpResponse, http } from 'msw'
import { mockUser } from '@/testing/mocks/data/user'

describe('MainNav', () => {
  let impersonationStatusCallCount = 0

  beforeEach(() => {
    window.localStorage.clear()
    impersonationStatusCallCount = 0
    server.use(
      http.get('http://localhost:3000/api/notifications/unified', () => {
        return HttpResponse.json({
          bell_notifications: [],
          unread_bell_count: 0,
          unread_message_count: 0,
        })
      }),
      http.get('http://localhost:3000/api/impersonation/status', () => {
        impersonationStatusCallCount += 1
        return HttpResponse.json({ is_impersonating: false })
      })
    )
  })

  it('renders login and register buttons when not authenticated', () => {
    renderWithRouter(<MainNav showAuthenticatedChrome={false} />, {
      initialAuthState: { isAuthenticated: false, user: null, isLoading: false },
    })

    expect(document.querySelector('a[href="/login"]')).toBeInTheDocument()
    expect(document.querySelector('a[href="/register"]')).toBeInTheDocument()
    expect(document.querySelector('a[href="/requests"]')).toBeInTheDocument()
    expect(document.querySelector('a[href="/"][title]')).not.toBeInTheDocument()
  })

  it('renders notification bell and user menu when authenticated', async () => {
    renderWithRouter(<MainNav showAuthenticatedChrome />, {
      initialAuthState: {
        isAuthenticated: true,
        user: {
          id: 1,
          name: 'Test User',
          email: 'test@example.com',
          email_verified_at: new Date().toISOString(),
        },
        isLoading: false,
      },
    })

    // Wait for notification bell to finish loading and check for its button
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /open notifications/i })).toBeInTheDocument()
    })
    expect(screen.getByText(/TU/i)).toBeInTheDocument() // User menu avatar with initials
    expect(document.querySelector('a[href="/requests"]')).toBeInTheDocument()
    expect(document.querySelector('a[href="/"]')).toBeInTheDocument()
    expect(document.querySelector('a[href="/groups"]')).not.toBeInTheDocument()
    expect(document.querySelector('a[href="/habits"]')).toBeInTheDocument()
    expect(document.querySelector('a[href="/finance"]')).toBeInTheDocument()
  })

  it('shares one impersonation status request across nav admin widgets', async () => {
    renderWithRouter(<MainNav showAuthenticatedChrome />, {
      initialAuthState: {
        isAuthenticated: true,
        user: {
          id: 1,
          name: 'Admin User',
          email: 'admin@example.com',
          email_verified_at: new Date().toISOString(),
          can_access_admin: true,
        },
        isLoading: false,
      },
    })

    await waitFor(() => {
      expect(impersonationStatusCallCount).toBe(1)
    })
  })

  it('always opens requests, even from the helpers page', () => {
    renderWithRouter(<MainNav showAuthenticatedChrome={false} />, {
      route: '/helpers',
      initialAuthState: { isAuthenticated: false, user: null, isLoading: false },
    })

    expect(screen.getByRole('link', { name: 'Requests' })).toHaveAttribute('href', '/requests')
  })

  it('shows a back button on detail pages, but not on main screens or in a chat', () => {
    const backButtonAt = (route: string) => {
      const { unmount } = renderWithRouter(<MainNav showAuthenticatedChrome />, {
        route,
        initialAuthState: { isAuthenticated: true, user: mockUser, isLoading: false },
      })
      const button = screen.queryByRole('button', { name: 'Go back' })
      unmount()
      return button
    }

    expect(backButtonAt('/pets/3')).not.toBeNull()
    expect(backButtonAt('/habits')).toBeNull()
    expect(backButtonAt('/messages/1')).toBeNull()
  })
})
