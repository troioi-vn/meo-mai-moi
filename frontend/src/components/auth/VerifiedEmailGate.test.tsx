import { afterEach, describe, expect, it } from 'vite-plus/test'
import { onlineManager } from '@tanstack/react-query'
import { act } from '@testing-library/react'
import { renderWithRouter, screen } from '@/testing'
import { mockUser } from '@/testing/mocks/data/user'
import { VerifiedEmailGate } from './VerifiedEmailGate'

const renderGate = (emailVerifiedAt: string | null) =>
  renderWithRouter(<VerifiedEmailGate>My pets</VerifiedEmailGate>, {
    initialAuthState: {
      isAuthenticated: true,
      user: { ...mockUser, email_verified_at: emailVerifiedAt },
      isLoading: false,
    },
  })

describe('VerifiedEmailGate', () => {
  afterEach(() => {
    act(() => {
      onlineManager.setOnline(true)
    })
  })

  it('offers no resend while offline', () => {
    onlineManager.setOnline(false)
    renderGate(null)

    expect(screen.queryByRole('heading', { name: 'Verify your email' })).not.toBeInTheDocument()
    expect(screen.queryByText('My pets')).not.toBeInTheDocument()
    // This is already the home page.
    expect(screen.queryByRole('button', { name: 'Go to home' })).not.toBeInTheDocument()
  })

  it('asks an unverified user to verify instead of showing the page', () => {
    renderGate(null)

    expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument()
    expect(screen.queryByText('My pets')).not.toBeInTheDocument()
  })

  it('shows the page to a verified user', () => {
    renderGate(new Date().toISOString())

    expect(screen.getByText('My pets')).toBeInTheDocument()
  })
})
