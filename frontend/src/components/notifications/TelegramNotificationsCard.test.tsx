import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { renderWithRouter, userEvent } from '@/testing'
import { server } from '@/testing/mocks/server'
import { TelegramNotificationsCard } from './TelegramNotificationsCard'

function mockStatus(connected: boolean, canDisconnect: boolean) {
  server.use(
    http.get('*/api/telegram/status', () =>
      HttpResponse.json({
        success: true,
        data: { is_connected: connected, can_disconnect: canDisconnect },
      })
    )
  )
}

describe('TelegramNotificationsCard', () => {
  afterEach(() => {
    window.Telegram = undefined
  })

  it('explains why the last sign-in method cannot be disconnected', async () => {
    mockStatus(true, false)
    renderWithRouter(<TelegramNotificationsCard />)
    expect(await screen.findByText(/only way to sign in/i)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Disconnect' })).toBeNull()
  })

  it('keeps the link and explains a last-method refusal if status changes', async () => {
    mockStatus(true, true)
    server.use(
      http.delete('*/api/telegram/disconnect', () =>
        HttpResponse.json({ success: false, data: null }, { status: 409 })
      )
    )
    renderWithRouter(<TelegramNotificationsCard />)
    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/lose Telegram sign-in/i)
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(await screen.findByText(/only way to sign in/i)).toBeVisible()
    expect(screen.getByText('Telegram connected')).toBeVisible()
  })

  it('shows the localized Mini App conflict without reporting success', async () => {
    window.Telegram = { WebApp: { initData: 'signed', ready: vi.fn(), expand: vi.fn() } }
    mockStatus(false, true)
    server.use(
      http.post('*/api/telegram/link-miniapp', () =>
        HttpResponse.json(
          { success: false, data: null, message: 'Account conflict' },
          { status: 409 }
        )
      )
    )
    renderWithRouter(<TelegramNotificationsCard />)
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Telegram' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Account conflict')
    expect(screen.queryByText('Telegram connected')).toBeNull()
  })
})
