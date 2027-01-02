import { act, renderWithRouter, screen, testQueryClient, userEvent, waitFor } from '@/testing'
import { getGetPlacementCitiesCountryCityQueryKey } from '@/api/generated/placement-cities/placement-cities'
import { afterEach, describe, it, expect, vi } from 'vite-plus/test'
import { format } from 'date-fns'
import RequestsPage from '@/pages/placement/RequestsPage'
import { delay, http, HttpResponse } from 'msw'
import { server } from '@/testing/mocks/server'
import { mockPet } from '@/testing/mocks/data/pets'

describe('RequestsPage', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('renders the page title', async () => {
    server.use(
      http.get('http://localhost:3000/api/pets/placement-requests', () => {
        return HttpResponse.json({ data: [mockPet] })
      })
    )
    renderWithRouter(<RequestsPage />)
    expect(await screen.findByRole('heading', { name: /placement requests/i })).toBeInTheDocument()
  })

  it('links to eligible city pages from the directory', async () => {
    const title = 'Cats looking for a home in Nha Trang'
    const path = '/requests/in/vn/nha--trang'
    server.use(
      http.get('http://localhost:3000/api/placement-cities', () =>
        HttpResponse.json({ data: [{ city_id: 19, path, title }] })
      )
    )

    renderWithRouter(<RequestsPage />, { route: '/requests' })

    expect(await screen.findByRole('link', { name: title })).toHaveAttribute('href', path)
  })

  it('preserves the shell title and renders the city heading when listings are empty', async () => {
    const title = 'Pets looking for a home in Nha Trang'
    const path = '/requests/in/vn/nha--trang'
    server.use(
      http.get('http://localhost:3000/api/placement-cities/vn/nha--trang', async () => {
        await delay(50)
        return HttpResponse.json({ data: { city_id: 19, path, title } })
      }),
      http.get('http://localhost:3000/api/pets/placement-requests', () =>
        HttpResponse.json({ data: [] })
      )
    )
    document.title = title

    renderWithRouter(<RequestsPage />, {
      route: path,
      routes: [{ path: '/requests/in/:country/:city', element: <RequestsPage /> }],
    })

    expect(document.title).toBe(title)
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(
      await screen.findByText('No pets are looking for help here right now.')
    ).toBeInTheDocument()
    expect(document.title).toBe(title)
  })

  it.each([
    { status: 500, shutsListing: false },
    { status: 404, shutsListing: true },
  ])('handles city status $status after loading the city', async ({ status, shutsListing }) => {
    const title = 'Pets looking for a home in Nha Trang'
    const path = '/requests/in/vn/nha-trang'
    const queryKey = getGetPlacementCitiesCountryCityQueryKey('vn', 'nha-trang')
    let failedStatus: number | null = null
    server.use(
      http.get('http://localhost:3000/api/placement-cities/vn/nha-trang', () =>
        failedStatus
          ? new HttpResponse(null, { status: failedStatus })
          : HttpResponse.json({ data: { city_id: 19, path, title } })
      ),
      http.get('http://localhost:3000/api/pets/placement-requests', () =>
        HttpResponse.json({ data: [] })
      )
    )

    renderWithRouter(<RequestsPage />, {
      route: path,
      routes: [{ path: '/requests/in/:country/:city', element: <RequestsPage /> }],
    })

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(
      await screen.findByText('No pets are looking for help here right now.')
    ).toBeInTheDocument()
    failedStatus = status
    await act(() => testQueryClient.invalidateQueries({ queryKey }))
    if (shutsListing) {
      expect(await screen.findByRole('heading', { name: /page not found/i })).toBeInTheDocument()
      expect(
        screen.queryByText('No pets are looking for help here right now.')
      ).not.toBeInTheDocument()

      failedStatus = 500
      await act(() => testQueryClient.invalidateQueries({ queryKey }))
      expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: title })).not.toBeInTheDocument()

      failedStatus = null
      await act(() => testQueryClient.invalidateQueries({ queryKey }))
      expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    } else {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
      expect(screen.getByText('No pets are looking for help here right now.')).toBeInTheDocument()
      expect(document.title).toBe(title)
    }
  })

  it('keeps listings out of a city page when the city lookup returns 404', async () => {
    const path = '/requests/in/vn/revoked'
    server.use(
      http.get('http://localhost:3000/api/placement-cities/vn/revoked', () =>
        HttpResponse.json({ success: false, message: 'Not found' }, { status: 404 })
      ),
      http.get('http://localhost:3000/api/pets/placement-requests', () =>
        HttpResponse.json({ data: [{ ...mockPet, city: { slug: 'revoked', country: 'VN' } }] })
      )
    )

    renderWithRouter(<RequestsPage />, {
      route: path,
      routes: [{ path: '/requests/in/:country/:city', element: <RequestsPage /> }],
    })

    expect(await screen.findByRole('heading', { name: /page not found/i })).toBeInTheDocument()
    expect(screen.queryByText(mockPet.name)).not.toBeInTheDocument()
  })

  it('uses only open requests for city card links and filters', async () => {
    const user = userEvent.setup()
    const path = '/requests/in/vn/nha-trang'
    server.use(
      http.get('http://localhost:3000/api/placement-cities/vn/nha-trang', () =>
        HttpResponse.json({ data: { city_id: 19, path, title: 'Cats in Nha Trang' } })
      ),
      http.get('http://localhost:3000/api/pets/placement-requests', () =>
        HttpResponse.json({
          data: [
            {
              ...mockPet,
              city_id: 19,
              placement_requests: [
                { id: 30, pet_id: mockPet.id, request_type: 'permanent', status: 'open' },
                { id: 31, pet_id: mockPet.id, request_type: 'pet_sitting', status: 'active' },
              ],
            },
          ],
        })
      )
    )

    renderWithRouter(<RequestsPage />, {
      route: path,
      routes: [
        { path: '/requests/in/:country/:city', element: <RequestsPage /> },
        { path: '/requests/30', element: <h1>Open permanent request</h1> },
      ],
    })

    const expandedLinks = await screen.findAllByRole('link', { name: mockPet.name })
    for (const link of expandedLinks) expect(link).toHaveAttribute('href', '/requests/30')

    await user.click(screen.getByLabelText('Compact view'))
    await user.click(screen.getByLabelText('Filters'))
    await user.click(screen.getByRole('button', { name: 'Pet Sitting' }))
    expect(await screen.findByText('No results match your filters.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Pet Sitting' }))
    await user.click(await screen.findByTestId(`pet-card-compact-${String(mockPet.id)}`))
    expect(await screen.findByRole('heading', { name: 'Open permanent request' })).toBeVisible()
    localStorage.removeItem('requests-view')
  })

  it('switches to the compact view and remembers it', async () => {
    const user = userEvent.setup()
    localStorage.removeItem('requests-view')
    server.use(
      http.get('http://localhost:3000/api/pets/placement-requests', () => {
        return HttpResponse.json({ data: [mockPet] })
      })
    )
    renderWithRouter(<RequestsPage />)
    await user.click(await screen.findByLabelText('Compact view'))

    expect(await screen.findByTestId(`pet-card-compact-${String(mockPet.id)}`)).toBeInTheDocument()
    expect(screen.getByLabelText('Expanded view')).toBeInTheDocument()
    expect(localStorage.getItem('requests-view')).toBe('compact')
    localStorage.removeItem('requests-view')
  })

  it('renders the filter controls', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('http://localhost:3000/api/pets/placement-requests', () => {
        return HttpResponse.json({ data: [mockPet] })
      })
    )
    renderWithRouter(<RequestsPage />)
    await user.click(await screen.findByLabelText('Filters'))

    // Request type chips
    expect(await screen.findByRole('button', { name: /foster \(paid\)/i })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /foster \(free\)/i })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /permanent/i })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /pet sitting/i })).toBeInTheDocument()

    // Country still a combobox
    expect(await screen.findByRole('combobox', { name: 'Country Filter' })).toBeInTheDocument()

    // Sort segmented buttons
    expect(await screen.findByRole('button', { name: /newest first/i })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /oldest first/i })).toBeInTheDocument()

    // Date rows
    expect(await screen.findByText(/pickup/i)).toBeInTheDocument()
    expect(await screen.findByText(/drop-off/i)).toBeInTheDocument()
    expect(
      await screen.findByRole('combobox', { name: 'Pickup Date Comparison' })
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('combobox', { name: 'Drop-off Date Comparison' })
    ).toBeInTheDocument()
  })

  it('hides drop-off date filter when permanent request type is selected', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('http://localhost:3000/api/pets/placement-requests', () => {
        return HttpResponse.json({ data: [mockPet] })
      })
    )
    renderWithRouter(<RequestsPage />)

    await user.click(await screen.findByLabelText('Filters'))

    // Initially, drop-off is visible
    expect(await screen.findByText(/drop-off/i)).toBeInTheDocument()

    // Click the "Permanent" chip
    await user.click(screen.getByRole('button', { name: /^permanent$/i }))

    // Drop-off should be hidden
    await waitFor(() => {
      expect(screen.queryByText(/drop-off/i)).not.toBeInTheDocument()
    })
  })

  it('renders a pet card', async () => {
    server.use(
      http.get('http://localhost:3000/api/pets/placement-requests', () => {
        return HttpResponse.json({ data: [mockPet] })
      })
    )
    renderWithRouter(<RequestsPage />)
    expect(await screen.findByText(/fluffy/i)).toBeInTheDocument()

    const requestLinks = screen.getAllByRole('link', { name: 'Fluffy' })
    requestLinks.forEach((link) => {
      expect(link).toHaveAttribute('href', '/requests/1')
    })
  })

  it('filters pets by request type', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('http://localhost:3000/api/pets/placement-requests', () => {
        return HttpResponse.json({
          data: [
            {
              ...mockPet,
              placement_requests: [
                {
                  id: 1,
                  pet_id: 1,
                  request_type: 'permanent',
                  start_date: '2025-08-01',
                  end_date: '2025-09-01',
                  status: 'open',
                  notes: 'Looking for permanent adoption',
                  created_at: '2025-07-20T00:00:00Z',
                  updated_at: '2025-07-20T00:00:00Z',
                  responses: [],
                },
              ],
            },
            {
              ...mockPet,
              id: 2,
              name: 'Whiskers',
              placement_requests: [
                {
                  id: 2,
                  pet_id: 2,
                  request_type: 'foster_free',
                  start_date: '2025-08-01',
                  end_date: '2025-09-01',
                  status: 'open',
                  notes: 'Looking for free fostering',
                  created_at: '2025-07-20T00:00:00Z',
                  updated_at: '2025-07-20T00:00:00Z',
                  responses: [],
                },
              ],
            },
          ],
        })
      })
    )
    renderWithRouter(<RequestsPage />)

    await user.click(await screen.findByLabelText('Filters'))

    // Initially, both pets are visible
    expect(await screen.findByText(/fluffy/i)).toBeInTheDocument()
    expect(await screen.findByText(/whiskers/i)).toBeInTheDocument()

    // Click the "Foster (Free)" chip
    await user.click(screen.getByRole('button', { name: /foster \(free\)/i }))

    // Only Whiskers should be visible
    await waitFor(() => {
      expect(screen.queryByText(/fluffy/i)).not.toBeInTheDocument()
      expect(screen.getByText(/whiskers/i)).toBeInTheDocument()
    })

    // Click "Permanent" chip — switches filter directly (no need to deselect first)
    await user.click(screen.getByRole('button', { name: /^permanent$/i }))

    // Only Fluffy should be visible
    await waitFor(() => {
      expect(screen.getByText(/fluffy/i)).toBeInTheDocument()
      expect(screen.queryByText(/whiskers/i)).not.toBeInTheDocument()
    })
  })

  it('filters pets by country', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('http://localhost:3000/api/pets/placement-requests', () => {
        return HttpResponse.json({
          data: [
            {
              ...mockPet,
              country: 'VN',
              placement_requests: [
                {
                  id: 1,
                  pet_id: 1,
                  request_type: 'permanent',
                  status: 'open',
                },
              ],
            },
            {
              ...mockPet,
              id: 2,
              name: 'Whiskers',
              country: 'US',
              placement_requests: [
                {
                  id: 2,
                  pet_id: 2,
                  request_type: 'foster_free',
                  status: 'open',
                },
              ],
            },
          ],
        })
      })
    )
    renderWithRouter(<RequestsPage />)

    await user.click(await screen.findByLabelText('Filters'))

    // Initially, both pets are visible
    expect(await screen.findByText(/fluffy/i)).toBeInTheDocument()
    expect(await screen.findByText(/whiskers/i)).toBeInTheDocument()

    // Select the "United States" filter via country combobox
    await user.click(screen.getByLabelText('Country Filter'))
    await user.click(screen.getByRole('option', { name: /united states/i }))

    // Only Whiskers (US) should be visible
    await waitFor(() => {
      expect(screen.queryByText(/fluffy/i)).not.toBeInTheDocument()
      expect(screen.getByText(/whiskers/i)).toBeInTheDocument()
    })
  })

  it('initializes sort from the query string', async () => {
    server.use(
      http.get('http://localhost:3000/api/pets/placement-requests', () => {
        return HttpResponse.json({
          data: [
            {
              ...mockPet,
              name: 'Newest',
              placement_requests: [
                {
                  id: 1,
                  pet_id: 1,
                  request_type: 'permanent',
                  status: 'open',
                  created_at: '2025-09-01T00:00:00Z',
                },
              ],
            },
            {
              ...mockPet,
              id: 2,
              name: 'Oldest',
              placement_requests: [
                {
                  id: 2,
                  pet_id: 2,
                  request_type: 'permanent',
                  status: 'open',
                  created_at: '2025-06-01T00:00:00Z',
                },
              ],
            },
          ],
        })
      })
    )

    renderWithRouter(<RequestsPage />, { initialEntries: ['/requests?sort=oldest'] })

    const initialOrder = await screen.findAllByText(/^(Oldest|Newest)$/)
    expect(initialOrder.map((el) => el.textContent)).toEqual(['Oldest', 'Newest'])
  })

  it('does not blame filters for an empty list when only the order changed', async () => {
    server.use(
      http.get('http://localhost:3000/api/pets/placement-requests', () =>
        HttpResponse.json({ success: true, data: [], message: '' })
      )
    )

    renderWithRouter(<RequestsPage />, { initialEntries: ['/requests?sort=oldest'] })

    expect(
      await screen.findByText('No pets are looking for help here right now.')
    ).toBeInTheDocument()
  })

  it.each(['America/New_York', 'Asia/Ho_Chi_Minh'])(
    'filters by the pickup day people see in %s',
    async (timeZone) => {
      vi.stubEnv('TZ', timeZone)
      const month = format(new Date(), 'yyyy-MM')
      const pets = [14, 15, 16].map((day) => ({
        ...mockPet,
        id: day,
        name: `Pickup on ${String(day)}`,
        placement_requests: [
          {
            id: day,
            pet_id: day,
            request_type: 'pet_sitting',
            status: 'open',
            start_date: `${month}-${String(day)}T00:00:00.000000Z`,
          },
        ],
      }))
      server.use(
        http.get('http://localhost:3000/api/pets/placement-requests', () =>
          HttpResponse.json({ success: true, data: pets, message: '' })
        )
      )
      const user = userEvent.setup()
      renderWithRouter(<RequestsPage />)
      const shown = () => screen.queryAllByText(/^Pickup on/).map((pet) => pet.textContent)

      await user.click(await screen.findByLabelText('Filters'))
      const [pickup] = screen.getAllByRole('button', { name: /pick a date|select date/i })
      if (!pickup) throw new Error('No pickup date button')
      await user.click(pickup)
      await user.click(screen.getByRole('button', { name: new RegExp(` 15(th)?,`) }))

      const compare = async (option: string) => {
        await user.keyboard('{Escape}')
        await user.click(screen.getByRole('combobox', { name: 'Pickup Date Comparison' }))
        await user.click(await screen.findByRole('option', { name: option }))
      }
      await compare('On')
      expect(shown()).toEqual(['Pickup on 15'])
      await compare('Before')
      expect(shown()).toEqual(['Pickup on 14'])
      await compare('After')
      expect(shown()).toEqual(['Pickup on 16'])
    }
  )

  it('sorts pets by placement request created_at', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('http://localhost:3000/api/pets/placement-requests', () => {
        return HttpResponse.json({
          data: [
            {
              ...mockPet,
              name: 'Newest',
              placement_requests: [
                {
                  id: 1,
                  pet_id: 1,
                  request_type: 'permanent',
                  status: 'open',
                  created_at: '2025-09-01T00:00:00Z',
                },
              ],
            },
            {
              ...mockPet,
              id: 2,
              name: 'Oldest',
              placement_requests: [
                {
                  id: 2,
                  pet_id: 2,
                  request_type: 'permanent',
                  status: 'open',
                  created_at: '2025-06-01T00:00:00Z',
                },
              ],
            },
          ],
        })
      })
    )

    renderWithRouter(<RequestsPage />)

    await user.click(await screen.findByLabelText('Filters'))

    const initialOrder = await screen.findAllByText(/^(Newest|Oldest)$/)
    expect(initialOrder.map((el) => el.textContent)).toEqual(['Newest', 'Oldest'])

    // Click the "Oldest first" sort button directly
    await user.click(screen.getByRole('button', { name: /oldest first/i }))

    await waitFor(() => {
      const reordered = screen.getAllByText(/^(Oldest|Newest)$/)
      expect(reordered.map((el) => el.textContent)).toEqual(['Oldest', 'Newest'])
    })
  })
})
