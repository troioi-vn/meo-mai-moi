import { onlineManager } from '@tanstack/react-query'
import { act, render, screen, waitFor, userEvent } from '@/testing'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vite-plus/test'
import { UpcomingVaccinationsSection } from './UpcomingVaccinationsSection'
import { server } from '@/testing/mocks/server'
import { http, HttpResponse } from 'msw'

const {
  buildVaccinationReminderIcsMock,
  createVaccinationReminderFilenameMock,
  presentIcsFileMock,
  isLikelyMobileDeviceMock,
  toastSuccessMock,
  toastErrorMock,
} = vi.hoisted(() => ({
  buildVaccinationReminderIcsMock: vi.fn(() => 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'),
  createVaccinationReminderFilenameMock: vi.fn(() => 'vaccination-reminder-test.ics'),
  presentIcsFileMock: vi.fn(async () => 'downloaded'),
  isLikelyMobileDeviceMock: vi.fn(() => false),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}))

vi.mock('@/utils/vaccinationCalendar', () => ({
  buildVaccinationReminderIcs: buildVaccinationReminderIcsMock,
  createVaccinationReminderFilename: createVaccinationReminderFilenameMock,
  presentIcsFile: presentIcsFileMock,
  isLikelyMobileDevice: isLikelyMobileDeviceMock,
}))

vi.mock('@/lib/i18n-toast', () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}))

// Mock current date to 2024-06-15
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.setSystemTime(new Date('2024-06-15T12:00:00Z'))
  buildVaccinationReminderIcsMock.mockClear()
  createVaccinationReminderFilenameMock.mockClear()
  presentIcsFileMock.mockClear()
  isLikelyMobileDeviceMock.mockClear()
  toastSuccessMock.mockClear()
  toastErrorMock.mockClear()
})

afterEach(() => {
  vi.useRealTimers()
})

const mockVaccinations = [
  {
    id: 1,
    pet_id: 1,
    vaccine_name: 'Rabies',
    administered_at: '2024-01-15',
    due_at: '2025-01-15', // Future
    notes: null,
    reminder_sent_at: null,
    created_at: '2024-01-15T00:00:00Z',
    updated_at: '2024-01-15T00:00:00Z',
  },
  {
    id: 2,
    pet_id: 1,
    vaccine_name: 'FVRCP',
    administered_at: '2024-03-15',
    due_at: '2024-06-20', // Due soon
    notes: 'Booster shot',
    reminder_sent_at: null,
    created_at: '2024-03-15T00:00:00Z',
    updated_at: '2024-03-15T00:00:00Z',
  },
]

describe('UpcomingVaccinationsSection', () => {
  beforeEach(() => {
    server.use(
      http.get('http://localhost:3000/api/pets/:petId/vaccinations', () => {
        return HttpResponse.json({
          data: { data: mockVaccinations, links: {}, meta: {} },
        })
      })
    )
  })

  it('shows active vaccinations from later pages', async () => {
    server.use(
      http.get('http://localhost:3000/api/pets/:petId/vaccinations', ({ request }) => {
        const page = new URL(request.url).searchParams.get('page')
        const record = page === '2' ? mockVaccinations[1] : mockVaccinations[0]
        return HttpResponse.json({
          success: true,
          data: { data: [record], meta: { last_page: 2 } },
        })
      })
    )
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)

    expect(await screen.findAllByText('FVRCP')).toHaveLength(2)
    expect(screen.getAllByText('Rabies')).toHaveLength(2)
  })

  it('withdraws photo deletion on disconnect and restores it on reconnect in the open viewer', async () => {
    const withPhoto = { ...mockVaccinations[0], photo_url: '/card.png' }
    const remove = vi.fn(() => HttpResponse.json({ data: mockVaccinations[0] }))
    server.use(
      http.get('http://localhost:3000/api/pets/1/vaccinations', () =>
        HttpResponse.json({ data: { data: [withPhoto], links: {}, meta: {} } })
      ),
      http.delete('http://localhost:3000/api/pets/1/vaccinations/1/photo', remove)
    )
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" species="dog" canEdit={true} />)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user.click(await screen.findByRole('button', { name: 'Vaccination record' }))
    await user.click(await screen.findByRole('button', { name: 'Delete photo' }))
    expect(screen.getByRole('alertdialog')).toBeVisible()

    try {
      act(() => {
        onlineManager.setOnline(false)
      })
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(screen.getByRole('dialog')).toBeVisible()
      expect(screen.queryByRole('button', { name: 'Delete photo' })).not.toBeInTheDocument()
      expect(remove).not.toHaveBeenCalled()
    } finally {
      act(() => {
        onlineManager.setOnline(true)
      })
    }
    await user.click(await screen.findByRole('button', { name: 'Delete photo' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => {
      expect(remove).toHaveBeenCalledTimes(1)
    })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('retries a failed photo on the new dose without repeating the renewal', async () => {
    const renew = vi.fn(() => HttpResponse.json({ data: { ...mockVaccinations[0], id: 42 } }))
    const upload = vi
      .fn()
      .mockImplementationOnce(() =>
        HttpResponse.json({ message: 'Upload failed' }, { status: 422 })
      )
      .mockImplementationOnce(() => HttpResponse.json({ data: { id: 42 } }))
    server.use(
      http.post('http://localhost:3000/api/pets/1/vaccinations/:recordId/renew', renew),
      http.post('http://localhost:3000/api/pets/1/vaccinations/42/photo', upload)
    )
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" species="dog" canEdit={true} />)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user.click((await screen.findAllByRole('button', { name: /^renew$/i }))[0]!)
    const dialog = await screen.findByRole('dialog')
    const input = dialog.querySelector<HTMLInputElement>('input[type=file]')!
    await user.upload(input, new File(['photo'], 'card.png', { type: 'image/png' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await user.click(await screen.findByRole('button', { name: 'Retry photo upload' }))
    await screen.findByText('Recorded')
    expect(renew).toHaveBeenCalledTimes(1)
    expect(upload).toHaveBeenCalledTimes(2)
  })

  it('opens renewal without focusing a form field', async () => {
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const renewButtons = await screen.findAllByRole('button', { name: /^renew$/i })
    await user.click(renewButtons[0]!)
    await screen.findByRole('dialog')
    expect(screen.queryByRole('button', { name: 'Clear due date' })).not.toBeInTheDocument()
    expect(document.activeElement?.matches('input, textarea, [role="combobox"]')).toBe(false)
  })

  it('makes a renewed overdue record active again from history', async () => {
    let completedAt: string | null = '2024-06-14T00:00:00Z'
    server.use(
      http.get('http://localhost:3000/api/pets/:petId/vaccinations', ({ request }) => {
        const showAll = new URL(request.url).searchParams.get('status') === 'all'
        const records =
          showAll || completedAt === null
            ? [{ ...mockVaccinations[0], due_at: '2024-06-01', completed_at: completedAt }]
            : []
        return HttpResponse.json({ data: { data: records, links: {}, meta: {} } })
      }),
      http.post('http://localhost:3000/api/pets/:petId/vaccinations/:recordId/reactivate', () => {
        completedAt = null
        return HttpResponse.json({ data: { ...mockVaccinations[0], completed_at: null } })
      })
    )
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await screen.findByText('No upcoming vaccinations scheduled.')
    expect(screen.getByText('Renewed')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Make active again' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit Rabies vaccination' }))
    const reactivate = screen.getByRole('button', { name: 'Make active again' })
    expect(reactivate).toHaveAttribute('type', 'button')
    await user.click(reactivate)
    await screen.findByText('Overdue since June 1, 2024')
    expect(screen.queryByRole('button', { name: 'Make active again' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByText('Renewed')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Overdue since June 1, 2024')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^renew$/i })).toBeInTheDocument()
    expect(toastSuccessMock).toHaveBeenCalledWith('pets:vaccinations.reactivateSuccess')
  })

  it('renders loading state initially', () => {
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)
    expect(screen.getByText('Loading...')).toBeInTheDocument()
  })

  it('renders section title', async () => {
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)
    await waitFor(() => {
      expect(screen.getByText('Vaccinations')).toBeInTheDocument()
    })
  })

  it('displays upcoming vaccinations', async () => {
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)
    await waitFor(() => {
      expect(screen.getAllByText('Rabies')).toHaveLength(2)
      expect(screen.getAllByText('FVRCP')).toHaveLength(2)
    })
  })

  it('shows due dates for vaccinations', async () => {
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)
    await waitFor(() => {
      expect(screen.getByText('Due January 15, 2025')).toBeInTheDocument()
      expect(screen.getByText('Due June 20, 2024')).toBeInTheDocument()
    })
  })

  it('shows add button when canEdit is true', async () => {
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /add new vaccination entry/i })).toBeInTheDocument()
    })
  })

  it('hides add button when canEdit is false', async () => {
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={false} />)
    await waitFor(() => {
      expect(screen.getByText('Vaccinations')).toBeInTheDocument()
    })
    expect(
      screen.queryByRole('button', { name: /add new vaccination entry/i })
    ).not.toBeInTheDocument()
  })

  it('shows form when add button is clicked', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /add new vaccination entry/i })).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /add new vaccination entry/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument()
    })
  })

  it('shows empty state when no upcoming vaccinations', async () => {
    server.use(
      http.get('http://localhost:3000/api/pets/:petId/vaccinations', () => {
        return HttpResponse.json({
          data: { data: [], links: {}, meta: {} },
        })
      })
    )

    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)
    await waitFor(() => {
      expect(screen.getByText('No upcoming vaccinations scheduled.')).toBeInTheDocument()
    })
  })

  it('exports vaccination reminder to calendar when calendar button is clicked', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)

    const exportButton = await screen.findByRole('button', {
      name: /add rabies reminder to calendar/i,
    })

    await user.click(exportButton)

    expect(buildVaccinationReminderIcsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        petId: 1,
        petName: 'Milo',
        vaccinationId: 1,
        vaccineName: 'Rabies',
        dueAt: '2025-01-15',
      })
    )
    expect(createVaccinationReminderFilenameMock).toHaveBeenCalled()
    expect(isLikelyMobileDeviceMock).toHaveBeenCalled()
    expect(presentIcsFileMock).toHaveBeenCalledWith(
      'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n',
      'vaccination-reminder-test.ics',
      { preferOpen: false }
    )
    expect(toastSuccessMock).toHaveBeenCalledWith('pets:vaccinations.calendarExport.success', {
      duration: 3000,
    })
  })

  it('does not show success toast if calendar share is cancelled', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    presentIcsFileMock.mockResolvedValueOnce('cancelled')

    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)

    const exportButton = await screen.findByRole('button', {
      name: /add rabies reminder to calendar/i,
    })

    await user.click(exportButton)

    expect(toastSuccessMock).not.toHaveBeenCalled()
  })

  it('uses preferOpen on mobile devices', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    isLikelyMobileDeviceMock.mockReturnValueOnce(true)

    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={true} />)

    const exportButton = await screen.findByRole('button', {
      name: /add rabies reminder to calendar/i,
    })

    await user.click(exportButton)

    expect(presentIcsFileMock).toHaveBeenCalledWith(
      'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n',
      'vaccination-reminder-test.ics',
      { preferOpen: true }
    )
  })

  it('calls onVaccinationChange callback when vaccination is added', async () => {
    const onVaccinationChange = vi.fn()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    server.use(
      http.post('http://localhost:3000/api/pets/:petId/vaccinations', () => {
        return HttpResponse.json({
          data: {
            id: 3,
            pet_id: 1,
            vaccine_name: 'New Vaccine',
            administered_at: '2024-06-15',
            due_at: '2025-06-15',
            notes: null,
          },
        })
      })
    )

    render(
      <UpcomingVaccinationsSection
        petId={1}
        petName="Milo"
        canEdit={true}
        onVaccinationChange={onVaccinationChange}
      />
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /add new vaccination entry/i })).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /add new vaccination entry/i }))

    // Fill out form - label is "Vaccine" not "Vaccine name"
    await waitFor(() => {
      expect(screen.getByText('Vaccine')).toBeInTheDocument()
    })

    const vaccineInput = screen.getByPlaceholderText('e.g. Rabies')
    await user.clear(vaccineInput)
    await user.type(vaccineInput, 'New Vaccine')

    // Submit the form
    await user.click(screen.getByRole('button', { name: /save/i }))

    await waitFor(() => {
      expect(onVaccinationChange).toHaveBeenCalled()
    })
  })

  it('shows all pages of recorded doses in read-only mode, newest first, including renewed and undated doses', async () => {
    server.use(
      http.get('http://localhost:3000/api/pets/:petId/vaccinations', ({ request }) => {
        const params = new URL(request.url).searchParams
        const page = params.get('page')
        const data =
          params.get('status') !== 'all'
            ? []
            : page === '2'
              ? [
                  {
                    ...mockVaccinations[0],
                    id: 26,
                    vaccine_name: 'Oldest',
                    administered_at: '2020-01-01',
                    completed_at: '2021-01-01',
                  },
                ]
              : Array.from({ length: 25 }, (_, i) => ({
                  ...mockVaccinations[0],
                  id: i + 1,
                  vaccine_name: 'Dose ' + String(i + 1),
                  due_at: null,
                  administered_at: '2024-01-' + String(i + 1).padStart(2, '0'),
                }))
        return HttpResponse.json({ data: { data, meta: { last_page: 2 } } })
      })
    )
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={false} />)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    expect(await screen.findByText('Dose 25')).toBeVisible()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.queryByText('Oldest')).not.toBeInTheDocument()
    await user.click(screen.getByText('Show all (26)'))
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(26)
    expect(items[0]).toHaveTextContent('Dose 25')
    expect(items[25]).toHaveTextContent('Oldest')
    expect(items[25]).toHaveTextContent('Renewed')
    expect(screen.getByText('No upcoming vaccinations scheduled.')).toBeVisible()
  })

  it('warns about an unavailable page without claiming there is no history', async () => {
    server.use(
      http.get('http://localhost:3000/api/pets/:petId/vaccinations', ({ request }) =>
        new URL(request.url).searchParams.get('page') === '2'
          ? HttpResponse.json({}, { status: 500 })
          : HttpResponse.json({ data: { data: [], meta: { last_page: 2 } } })
      )
    )
    render(<UpcomingVaccinationsSection petId={1} petName="Milo" canEdit={false} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Some vaccination records could not be loaded.'
    )
    expect(screen.queryByText('No vaccinations recorded here.')).not.toBeInTheDocument()
    expect(screen.queryByText('No upcoming vaccinations scheduled.')).not.toBeInTheDocument()
  })
})
