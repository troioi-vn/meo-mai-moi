import { Link } from 'react-router-dom'
import { expect, it, vi } from 'vite-plus/test'
import { onlineManager } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import App from './App'
import { cleanup, renderWithRouter, screen, waitFor, within } from '@/testing'
import { AuthProvider } from '@/contexts/AuthContext'
import { writeCachedAuthUser } from '@/lib/auth-identity-cache'
import { mockUser } from '@/testing/mocks/data/user'
import { server } from '@/testing/mocks/server'

function holdResponse() {
  let release!: () => void
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  return { wait, release }
}

it('keeps the direct shell title during loading and clears stale titles during navigation', async () => {
  const firstPet = holdResponse()
  const secondPet = holdResponse()

  server.use(
    http.get('http://localhost:3000/api/pets/101/view', async () => {
      await firstPet.wait
      return HttpResponse.json({
        data: { id: 101, name: 'Minnie', status: 'lost', city: 'Hanoi', country: 'VN' },
      })
    }),
    http.get('http://localhost:3000/api/pets/102/view', async () => {
      await secondPet.wait
      return HttpResponse.json({ data: { id: 102, name: 'Boris', status: 'lost' } })
    }),
    http.get(
      'http://localhost:3000/api/pets/103/view',
      () => new HttpResponse(null, { status: 404 })
    ),
    http.get('http://localhost:3000/api/pets/104/view', () =>
      HttpResponse.json({ data: { id: 104, name: 'Private pet', status: 'active' } })
    ),
    http.get('http://localhost:3000/api/helpers/105', () =>
      HttpResponse.json({ data: { id: 105, city: { name: 'Kyiv' }, country: 'UA' } })
    )
  )
  document.title = 'Minnie in Hanoi, VN'

  const { user } = renderWithRouter(
    <>
      <nav aria-label="Title test links">
        <Link to="/pets/102/view">Second pet</Link>
        <Link to="/pets/103/view">Missing pet</Link>
        <Link to="/pets/104/view">Private pet link</Link>
        <Link to="/helpers/105">A helper</Link>
        <Link to="/title-test-unknown">Unknown route</Link>
      </nav>
      <App />
    </>,
    { route: '/pets/101/view' }
  )

  expect(document.title).toBe('Minnie in Hanoi, VN')
  firstPet.release()
  expect(await screen.findByRole('heading', { name: 'Minnie', level: 1 })).toBeInTheDocument()
  expect(document.title).toBe('Minnie in Hanoi, VN')

  await user.click(screen.getByRole('link', { name: 'Second pet' }))
  await waitFor(() => {
    expect(document.title).toBe('Meo Mai Moi')
  })
  secondPet.release()
  await waitFor(() => {
    expect(document.title).toBe('Boris on Meo Mai Moi')
  })

  await user.click(screen.getByRole('link', { name: 'Missing pet' }))
  expect(await screen.findByText('Pet not found')).toBeInTheDocument()
  expect(document.title).toBe('Meo Mai Moi')

  await user.click(screen.getByRole('link', { name: 'Private pet link' }))
  expect(await screen.findByRole('heading', { name: 'Private pet', level: 1 })).toBeInTheDocument()
  expect(document.title).toBe('Meo Mai Moi')

  await user.click(screen.getByRole('link', { name: 'A helper' }))
  await waitFor(() => {
    expect(document.title).toBe('Someone in Kyiv, UA offering to help')
  })
  expect(document.head.querySelectorAll('title')).toHaveLength(1)

  await user.click(screen.getByRole('link', { name: 'Unknown route' }))
  expect(await screen.findByRole('heading', { name: '404' })).toBeInTheDocument()
  expect(document.title).toBe('Meo Mai Moi')
  expect(document.head.querySelectorAll('title')).toHaveLength(1)
})

it('shows the phone title when cached auth renders the header on the first commit', async () => {
  const media = vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    Object.assign(new EventTarget(), {
      media: query,
      matches: query === '(width < 48rem)',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })
  )
  const wasOnline = onlineManager.isOnline()
  onlineManager.setOnline(false)
  writeCachedAuthUser(mockUser)

  try {
    renderWithRouter(
      <AuthProvider>
        <App />
      </AuthProvider>,
      { route: '/settings/account' }
    )

    expect(await screen.findByRole('heading', { name: 'Settings', level: 1 })).toBeInTheDocument()
    const title = await within(screen.getByRole('banner')).findByText('Settings')
    expect(title.closest('[aria-hidden="true"]')).toBeInTheDocument()
  } finally {
    cleanup()
    onlineManager.setOnline(wasOnline)
    media.mockRestore()
  }
})
