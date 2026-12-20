import { focusManager } from '@tanstack/react-query'
import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import { renderWithRouter } from '@/testing'
import { server } from '@/testing/mocks/server'
import { TelegramNotificationsCard } from './TelegramNotificationsCard'

function mockStatus(connected: boolean, canDisconnect: boolean) {
  server.use(
    http.get('*/api/telegram/status', () =>
      HttpResponse.json({
        success: true,
        data: { can_deliver: connected, is_connected: true, can_disconnect: canDisconnect },
      })
    )
  )
}

describe('TelegramNotificationsCard', () => {
  afterEach(() => {
    focusManager.setFocused(undefined)
    window.Telegram = undefined
  })

  it('keeps delivery separate from sign-in and links to Account', async () => {
    mockStatus(true, false)
    renderWithRouter(<TelegramNotificationsCard />)
    expect(await screen.findByText('Telegram alerts available')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Ways to sign in' })).toHaveAttribute(
      'href',
      '/settings/account'
    )
    expect(screen.queryByRole('button', { name: 'Disconnect' })).toBeNull()
    focusManager.setFocused(false)
    mockStatus(false, true)
    focusManager.setFocused(true)
    await waitFor(() => {
      expect(screen.queryByText('Telegram alerts available')).toBeNull()
    })
    expect(screen.queryByRole('button', { name: 'Connect Telegram' })).toBeNull()
  })
})

it('explains how to enable alerts when Telegram is only a sign-in method', async () => {
  server.use(
    http.get('*/api/telegram/status', () =>
      HttpResponse.json({
        success: true,
        data: {
          can_deliver: false,
          is_connected: true,
          can_disconnect: true,
          bot_url: 'https://t.me/example_bot?start=login',
        },
      })
    )
  )
  renderWithRouter(<TelegramNotificationsCard />)
  expect(await screen.findByText(/open the bot with the same Telegram account/i)).toBeVisible()
  expect(screen.getByRole('link', { name: 'Open Telegram' })).toHaveAttribute(
    'href',
    'https://t.me/example_bot?start=login'
  )
  expect(screen.queryByText('Telegram alerts available')).toBeNull()
})
