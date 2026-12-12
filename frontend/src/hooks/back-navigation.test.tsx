import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter, Link, useLocation, useNavigate } from 'react-router-dom'
import { useGoBack } from './use-go-back'
import { useScrollMemory } from './use-scroll-memory'
import { clearScrollPositions, getScrollPosition } from '@/lib/scroll-positions'

function LateBackButton() {
  useGoBack()
  return null
}

// Back navigation reads the browser's own history, so these use BrowserRouter.
function Screen() {
  const goBack = useGoBack()
  const goBackFromElsewhere = useGoBack()
  const [isLoaded, setIsLoaded] = useState(false)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  useScrollMemory()

  return (
    <>
      <output data-testid="path">{pathname}</output>
      <Link to="/groups/2/settings">Group</Link>
      <Link to="/pets/3">Pet</Link>
      <Link to="/habits" replace>
        Deleted
      </Link>
      <button onClick={() => void navigate('/finance/1/accounts', { replace: true })}>Tab</button>
      <button
        onClick={() => {
          goBack('/parent')
        }}
      >
        Back
      </button>
      <button
        onClick={() => {
          goBack('/parent')
          goBack('/parent')
          goBackFromElsewhere('/parent')
        }}
      >
        Back twice
      </button>
      <button
        onClick={() => {
          setIsLoaded(true)
        }}
      >
        Finish loading
      </button>
      {isLoaded && <LateBackButton />}
    </>
  )
}

const open = (path: string) => {
  window.history.replaceState(null, '', path)
  render(
    <BrowserRouter>
      <Screen />
    </BrowserRouter>
  )
  return userEvent.setup()
}

const scrollTo = (top: number) => {
  window.scrollTo(0, top)
  window.dispatchEvent(new Event('scroll'))
}

/** Exact, because '/' is part of every path and would end the wait before the screen changes. */
const expectPath = (path: string) =>
  waitFor(() => {
    expect(screen.getByTestId('path').textContent).toBe(path)
  })

describe('back navigation', () => {
  beforeEach(() => {
    clearScrollPositions()
    vi.stubGlobal('scrollY', 0)
    vi.stubGlobal('scrollTo', (_: number, top: number) => {
      vi.stubGlobal('scrollY', top)
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('returns to the previous screen rather than the parent', async () => {
    const user = open('/')
    await user.click(screen.getByText('Group'))
    await user.click(screen.getByText('Pet'))

    await user.click(screen.getByText('Back'))

    await expectPath('/groups/2/settings')
  })

  it('leaves a screen once, however often it is asked to', async () => {
    const user = open('/')
    await user.click(screen.getByText('Group'))
    await user.click(screen.getByText('Pet'))

    // Counted, because jsdom merges two quick steps that a browser adds up.
    const historySteps = vi.spyOn(window.history, 'go')
    await user.click(screen.getByText('Back twice'))
    await expectPath('/groups/2/settings')
    expect(historySteps).toHaveBeenCalledTimes(1)

    // The next screen can be left as usual.
    await user.click(screen.getByText('Back'))
    await expectPath('/')
  })

  it('leaves a screen once when another back button appears meanwhile', async () => {
    const user = open('/')
    await user.click(screen.getByText('Group'))
    await user.click(screen.getByText('Pet'))

    // Held, as if the browser had not moved yet.
    const historySteps = vi.spyOn(window.history, 'go').mockImplementation(() => undefined)
    await user.click(screen.getByText('Back'))
    await user.click(screen.getByText('Finish loading'))
    await user.click(screen.getByText('Back'))
    expect(historySteps).toHaveBeenCalledTimes(1)

    historySteps.mockRestore()
    window.history.go(-1)
    await expectPath('/groups/2/settings')
  })

  it('leads to the parent when the app was opened on this screen', async () => {
    const user = open('/pets/3')

    await user.click(screen.getByText('Back'))

    await expectPath('/parent')
  })

  it('opens new screens at the top and restores the position on the way back', async () => {
    const user = open('/')
    scrollTo(800)

    await user.click(screen.getByText('Pet'))
    expect(window.scrollY).toBe(0)

    await user.click(screen.getByText('Back'))
    await expectPath('/')
    expect(window.scrollY).toBe(800)
  })

  it('keeps the position when only a tab inside the screen changes', async () => {
    const user = open('/finance/1/overview')
    scrollTo(120)

    await user.click(screen.getByText('Tab'))

    await expectPath('/finance/1/accounts')
    expect(window.scrollY).toBe(120)
    // Recorded without another scroll, so that a reload finds it.
    const { key } = window.history.state as { key: string }
    expect(getScrollPosition(`${key}:/finance/1/accounts`)).toBe(120)
  })

  it('opens a list at the top after its detail page is replaced', async () => {
    const user = open('/habits/5')
    scrollTo(300)

    await user.click(screen.getByText('Deleted'))

    await expectPath('/habits')
    expect(window.scrollY).toBe(0)
  })
})
