import { focusManager } from '@tanstack/react-query'
import { act, screen } from '@testing-library/react'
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
    focusManager.setFocused(undefined)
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
      http.delete('*/api/telegram/disconnect', () => {
        mockStatus(true, false)
        return HttpResponse.json({ success: false, data: null }, { status: 409 })
      })
    )
    renderWithRouter(<TelegramNotificationsCard />)
    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/lose Telegram sign-in/i)
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(await screen.findByText(/only way to sign in/i)).toBeVisible()
    expect(screen.getByText('Telegram connected')).toBeVisible()
  })

  it('refreshes eligibility when returning from another tab after adding a backup', async () => {
    mockStatus(true, false)
    renderWithRouter(<TelegramNotificationsCard />)
    expect(await screen.findByText(/only way to sign in/i)).toBeVisible()
    focusManager.setFocused(false)
    mockStatus(true, true)
    focusManager.setFocused(true)
    expect(await screen.findByRole('button', { name: 'Disconnect' })).toBeVisible()
  })

  it('refreshes the status after explicitly reconnecting a leftover chat and disconnecting', async () => {
    window.Telegram = { WebApp: { initData: 'signed', ready: vi.fn(), expand: vi.fn() } }
    mockStatus(false, true)
    server.use(
      http.post('*/api/telegram/link-miniapp', () => {
        mockStatus(true, true)
        return HttpResponse.json({
          success: true,
          data: { is_connected: true, telegram_chat_id: '123' },
        })
      }),
      http.delete('*/api/telegram/disconnect', () => {
        mockStatus(false, true)
        return HttpResponse.json({ success: true, data: { message: 'Disconnected' } })
      })
    )
    renderWithRouter(<TelegramNotificationsCard />)
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Telegram' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect' }))
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(await screen.findByRole('button', { name: 'Connect Telegram' })).toBeEnabled()
  })

  it('polls only while waiting for the private bot link', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    try {
      mockStatus(false, true)
      server.use(
        http.post('*/api/telegram/link-token', () =>
          HttpResponse.json({ success: true, data: { link_url: 'https://t.me/bot?start=token' } })
        )
      )
      renderWithRouter(<TelegramNotificationsCard />)
      const connect = await screen.findByRole('button', { name: 'Connect Telegram' })
      mockStatus(true, false)
      await act(() => vi.advanceTimersByTimeAsync(3000))
      expect(connect).toBeEnabled()
      await userEvent.click(connect)
      expect(await screen.findByRole('button', { name: /connecting/i })).toBeDisabled()
      expect(open).toHaveBeenCalledWith('https://t.me/bot?start=token', '_blank', 'noopener')
      await act(() => vi.advanceTimersByTimeAsync(3000))
      expect(await screen.findByText(/only way to sign in/i)).toBeVisible()
      mockStatus(false, true)
      await act(() => vi.advanceTimersByTimeAsync(3000))
      expect(screen.getByText('Telegram connected')).toBeVisible()
    } finally {
      open.mockRestore()
      vi.useRealTimers()
    }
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
