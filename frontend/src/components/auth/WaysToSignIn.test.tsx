import { focusManager } from '@tanstack/react-query'
import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, it, expect, vi } from 'vite-plus/test'
import type { SignInMethodsResponse } from '@/api/generated/model'
import { renderWithRouter } from '@/testing'
import { mockUser } from '@/testing/mocks/data/user'
import { server } from '@/testing/mocks/server'
import { WaysToSignIn } from './WaysToSignIn'

function show(overrides: Partial<SignInMethodsResponse> = {}) {
  const data: SignInMethodsResponse = {
    account_id: mockUser.id,
    google_connected: false,
    google: null,
    email: null,
    password: false,
    pending_email: null,
    telegram: '@linh',
    request: null,
    ...overrides,
  }
  server.use(http.get('*/api/sign-in/methods', () => HttpResponse.json({ success: true, data })))
  const view = renderWithRouter(<WaysToSignIn onDeleted={vi.fn()}>{null}</WaysToSignIn>, {
    initialAuthState: { user: mockUser, isAuthenticated: true },
  })
  return { user: view.user, data }
}

describe('Ways to sign in', () => {
  afterEach(() => {
    window.Telegram = undefined
    focusManager.setFocused(undefined)
  })
  it('keeps password controls available without requesting provider data before verification', async () => {
    const methods = vi.fn()
    server.use(
      http.get('*/api/sign-in/methods', () => {
        methods()
        return new HttpResponse(null, { status: 403 })
      })
    )
    const { user } = renderWithRouter(<WaysToSignIn onDeleted={vi.fn()}>{null}</WaysToSignIn>, {
      initialAuthState: {
        user: { ...mockUser, email_verified_at: null, has_password: true },
        isAuthenticated: true,
      },
    })
    await user.click(screen.getByRole('button', { name: 'Change password' }))
    expect(screen.getByLabelText('Current password')).toBeVisible()
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Delete account' }))
    expect(screen.getByLabelText('Your password')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(
      screen.queryByRole('button', { name: /Connect Google|Connect Telegram|Retry/ })
    ).toBeNull()
    expect(methods).not.toHaveBeenCalled()
  })
  it('points to Support when a Telegram confirmation times out', async () => {
    const { user, data } = show()
    server.use(
      http.post('*/api/sign-in/request', () => {
        data.request = {
          provider: 'telegram',
          action: 'delete',
          identity: null,
          confirmation: null,
          error: null,
        }
        return HttpResponse.json({
          success: true,
          data: { url: 'https://t.me/testbot?start=example' },
        })
      })
    )
    await screen.findByText(/@linh/)
    await user.click(screen.getByRole('button', { name: 'Delete account' }))
    await user.click(screen.getByRole('button', { name: 'Confirm with Telegram' }))
    await screen.findByText(/Tap Start/)
    focusManager.setFocused(false)
    data.request = null
    focusManager.setFocused(true)
    expect(await screen.findByText(/expired.*Settings → Support/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Delete my account' })).toBeNull()
  })
  it('opens Google externally and only confirms the identity back in the Mini App', async () => {
    const openLink = vi.fn()
    const sdk = { initData: 'signed', ready: vi.fn(), expand: vi.fn(), openLink }
    window.Telegram = { WebApp: sdk }
    const { user, data } = show()
    const confirm = vi.fn()
    const url = 'https://example.org/auth/google/redirect?proof=token'
    server.use(
      http.post('*/api/sign-in/request', async ({ request }) => {
        expect(await request.json()).toEqual({ provider: 'google', action: 'connect' })
        data.request = {
          provider: 'google',
          action: 'connect',
          identity: null,
          confirmation: null,
          error: null,
        }
        return HttpResponse.json({ success: true, data: { url } })
      }),
      http.post('*/api/sign-in/confirm', async ({ request }) => {
        confirm(await request.json())
        data.request = null
        data.google_connected = true
        data.google = 'linh@example.org'
        return new HttpResponse(null, { status: 204 })
      })
    )
    await user.click(await screen.findByRole('button', { name: 'Connect Google' }))
    await user.click(await screen.findByRole('button', { name: 'Open browser' }))
    expect(openLink).toHaveBeenCalledWith(url)
    focusManager.setFocused(false)
    data.request = {
      provider: 'google',
      action: 'connect',
      identity: 'linh@example.org',
      confirmation: 'secret',
      error: null,
    }
    focusManager.setFocused(true)
    expect(await screen.findByText(/Google · linh@example.org/)).toBeVisible()
    expect(screen.getByText(/Meo Mai Moi · Test User/)).toBeVisible()
    expect(confirm).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirm connection' }))
    await waitFor(() => {
      expect(confirm).toHaveBeenCalledWith({ action: 'connect', confirmation: 'secret' })
    })
    expect(await screen.findByText(/Connected · linh@example.org/)).toBeVisible()
  })
  it('offers password setup for verified contact mail without implying it is the Google identity', async () => {
    const { user } = show({ email: 'contact@example.org', google_connected: true, telegram: null })
    expect(await screen.findByText(/contact@example.org · No password/)).toBeVisible()
    expect(screen.getByText('Connected')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Manage' }))
    expect(screen.getByText(/only way to sign in/i)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Disconnect Google' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Set password' }))
    expect(screen.getByRole('button', { name: /set password via email/i })).toBeVisible()
  })
  it('lets a passwordless user verify deletion with a connected provider', async () => {
    const { user } = show()
    await screen.findByText(/@linh/)
    await user.click(screen.getByRole('button', { name: 'Delete account' }))
    expect(screen.getByRole('button', { name: 'Confirm with Telegram' })).toBeVisible()
    expect(screen.queryByLabelText('Your password')).toBeNull()
  })
  it('shows the support route instead of waiting for an unavailable bot', async () => {
    const { user } = show()
    const message = 'Telegram confirmation is unavailable. Contact us in Settings → Support.'
    server.use(
      http.post('*/api/sign-in/request', () =>
        HttpResponse.json({ success: false, data: null, message }, { status: 503 })
      )
    )
    await user.click(await screen.findByRole('button', { name: 'Delete account' }))
    await user.click(screen.getByRole('button', { name: 'Confirm with Telegram' }))
    expect(await screen.findByText(message)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeVisible()
  })
  it('allows cancellation of a pending proof without binding', async () => {
    const { user, data } = show({
      request: {
        provider: 'google',
        action: 'connect',
        identity: 'someone@example.org',
        confirmation: 'proof',
        error: null,
      },
    })
    server.use(
      http.delete('*/api/sign-in/request', () => {
        data.request = null
        return new HttpResponse(null, { status: 204 })
      })
    )
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(screen.getByRole('button', { name: 'Connect Google' })).toBeVisible()
  })
})
