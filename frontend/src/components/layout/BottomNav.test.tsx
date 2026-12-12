import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { useLocation } from 'react-router-dom'
import { act, renderWithRouter, screen } from '@/testing'
import { mockUser } from '@/testing/mocks/data/user'
import { consumeListScrollPosition, saveListScrollPosition } from '@/lib/scroll-restoration'
import { BottomNav } from './BottomNav'

function LocationPath() {
  return <output data-testid="location-path">{useLocation().pathname}</output>
}

const signedIn = { isAuthenticated: true, user: mockUser, isLoading: false }

const renderNav = (route: string, initialAuthState: object = signedIn) =>
  renderWithRouter(
    <>
      <BottomNav />
      <LocationPath />
      <input aria-label="Note" />
    </>,
    { route, initialAuthState }
  )

describe('BottomNav', () => {
  const scrollTo = vi.fn()

  beforeEach(() => {
    scrollTo.mockClear()
    vi.stubGlobal('scrollTo', scrollTo)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('labels the four sections and marks the current one', () => {
    renderNav('/groups/2')

    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Pets',
      'Habits',
      'Finances',
      'Requests',
    ])
    expect(screen.getByRole('link', { name: 'Pets' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('link', { name: 'Habits' })).not.toHaveAttribute('aria-current')
  })

  it('is absent for guests and in open chats', () => {
    const guest = renderNav('/requests', { isAuthenticated: false, user: null, isLoading: false })
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    guest.unmount()

    renderNav('/messages/1')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('opens another section at the top of the page', async () => {
    const { user } = renderNav('/')

    await user.click(screen.getByRole('link', { name: 'Habits' }))

    expect(screen.getByTestId('location-path')).toHaveTextContent('/habits')
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
  })

  it('returns to the main screen first, then scrolls it to the top', async () => {
    const { user } = renderNav('/habits/5')
    const habits = screen.getByRole('link', { name: 'Habits' })

    await user.click(habits)
    expect(screen.getByTestId('location-path')).toHaveTextContent(/^\/habits$/)
    scrollTo.mockClear()

    await user.click(habits)
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
  })

  it('forgets the saved list position, which is only for going back', async () => {
    saveListScrollPosition('/requests')
    const { user } = renderNav('/requests/9')

    await user.click(screen.getByRole('link', { name: 'Requests' }))

    expect(consumeListScrollPosition('/requests')).toBeNull()
  })

  it('hides while the on-screen keyboard is open', async () => {
    const viewport = Object.assign(new EventTarget(), { height: window.innerHeight, scale: 1 })
    vi.stubGlobal('visualViewport', viewport)
    const { user } = renderNav('/')
    const nav = screen.getByRole('navigation')
    const resizeTo = (height: number) => {
      act(() => {
        viewport.height = height
        viewport.dispatchEvent(new Event('resize'))
      })
    }

    await user.click(screen.getByLabelText('Note'))
    expect(nav).not.toHaveClass('invisible')

    resizeTo(window.innerHeight - 300)
    expect(nav).toHaveClass('invisible')

    resizeTo(window.innerHeight)
    expect(nav).not.toHaveClass('invisible')
  })
})
