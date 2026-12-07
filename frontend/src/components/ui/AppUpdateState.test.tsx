import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppUpdateState } from './AppUpdateState'

const pwa = vi.hoisted(() => ({
  recoverFromStaleApp: vi.fn().mockResolvedValue(undefined),
  claimAutomaticStaleAppRecovery: vi.fn(() => true),
}))

vi.mock('@/pwa', () => pwa)

describe('AppUpdateState', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
  })

  it('reads as an update prompt rather than an error', () => {
    render(<AppUpdateState />)

    expect(screen.getByText('A new version is available')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Update now' })).toBeInTheDocument()
  })

  it('recovers on its own without waiting for a tap', () => {
    render(<AppUpdateState />)

    expect(pwa.recoverFromStaleApp).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Update now' })).toBeDisabled()
  })

  it('leaves the choice to the user when the automatic attempt was used recently', async () => {
    pwa.claimAutomaticStaleAppRecovery.mockReturnValueOnce(false)
    const user = userEvent.setup()
    render(<AppUpdateState />)

    expect(pwa.recoverFromStaleApp).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Update now' }))

    expect(pwa.recoverFromStaleApp).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Update now' })).toBeDisabled()
  })

  it('offers the button again when the page survives the attempt', () => {
    vi.useFakeTimers()
    render(<AppUpdateState />)
    expect(screen.getByRole('button', { name: 'Update now' })).toBeDisabled()

    act(() => {
      vi.advanceTimersByTime(10_000)
    })

    expect(screen.getByRole('button', { name: 'Update now' })).toBeEnabled()
  })
})
