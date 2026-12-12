import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vite-plus/test'
import { BrowserRouter, Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AllTheProviders } from '@/testing/providers'
import HabitDetailPage from './HabitDetailPage'
import { onlineManager, QueryClient } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '@/testing/mocks/server'
import { handleReplayOperationError } from '@/offline/sync/replay-operation-error'
import {
  claimPendingOperation,
  enqueueOperation,
  isPendingHabitUpdateOperation,
  listOperations,
  resetOperationsStoreForTests,
} from '@/offline/operations'

const habitsDayApi = vi.hoisted(() => ({
  getHabitDayEntries: vi.fn(),
  putHabitDayEntries: vi.fn(),
}))

const habitMutations = vi.hoisted(() => ({
  updateHabit: vi.fn(),
  archiveHabit: vi.fn(),
  restoreHabit: vi.fn(),
  deleteHabit: vi.fn(),
}))

const habitQueries = vi.hoisted(() => ({
  useGetHabitsHabitHeatmap: vi.fn(),
}))

const defaultMockHabit = {
  id: 1,
  name: 'test',
  timezone: 'UTC',
  value_type: 'integer_scale',
  scale_min: 1,
  scale_max: 10,
  day_summary_mode: 'average_scored_pets',
  pet_count: 1,
  share_with_coowners: false,
  reminder_enabled: false,
  reminder_time: null as string | null,
  reminder_weekdays: [],
  archived_at: null,
  updated_at: undefined as string | undefined,
  pets: [{ id: 101, name: 'Tets' }],
  capabilities: {
    can_edit: true,
    can_archive: true,
    can_delete: true,
  },
}
let mockHabit = { ...defaultMockHabit }

vi.mock('@/api/habits-day', () => ({
  getHabitDayEntries: habitsDayApi.getHabitDayEntries,
  putHabitDayEntries: habitsDayApi.putHabitDayEntries,
}))

vi.mock('@/api/generated/habits/habits', () => ({
  getGetHabitsQueryKey: () => ['/habits'],
  getGetHabitsHabitQueryKey: (habitId: number) => [`/habits/${String(habitId)}`],
  getGetHabitsHabitHeatmapQueryKey: (habitId: number, params?: unknown) => [
    `/habits/${String(habitId)}/heatmap`,
    params,
  ],
  getGetHabitsHabitPetSummaryQueryKey: (habitId: number, params?: unknown) => [
    `/habits/${String(habitId)}/pet-summary`,
    ...(params ? [params] : []),
  ],
  useGetHabitsHabit: () => ({
    data: mockHabit,
    isLoading: false,
  }),
  useGetHabitsHabitHeatmap: habitQueries.useGetHabitsHabitHeatmap,
  useGetHabitsHabitPetSummary: () => ({
    data: { start_date: '2026-01-01', end_date: '2026-01-07', pets: [] },
    isLoading: false,
  }),
  usePutHabitsHabit: () => ({
    mutateAsync: habitMutations.updateHabit,
    isPending: false,
  }),
  usePostHabitsHabitArchive: () => ({
    mutateAsync: habitMutations.archiveHabit,
    isPending: false,
  }),
  usePostHabitsHabitRestore: () => ({
    mutateAsync: habitMutations.restoreHabit,
    isPending: false,
  }),
  useDeleteHabitsHabit: () => ({
    mutateAsync: habitMutations.deleteHabit,
    isPending: false,
  }),
}))

vi.mock('@/api/generated/pets/pets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/generated/pets/pets')>()

  return {
    ...actual,
    useGetMyPetsSections: () => ({
      data: {
        owned: [
          { id: 101, name: 'Tets', photo_url: null },
          { id: 202, name: 'Milo', photo_url: null },
        ],
      },
    }),
  }
})

function LocationDisplay() {
  const location = useLocation()

  return <div data-testid="location-display">{location.pathname}</div>
}

function renderHabitDetail(initialEntry = '/habits/1') {
  const ui = () => (
    <MemoryRouter initialEntries={[initialEntry]}>
      <AllTheProviders initialAuthState={{ isAuthenticated: true, isLoading: false }}>
        <Routes>
          <Route
            path="/habits/:id"
            element={
              <>
                <HabitDetailPage />
                <LocationDisplay />
              </>
            }
          />
          <Route
            path="/habits/:id/edit"
            element={
              <>
                <HabitDetailPage />
                <LocationDisplay />
              </>
            }
          />
        </Routes>
      </AllTheProviders>
    </MemoryRouter>
  )
  const view = render(ui())
  return {
    ...view,
    user: userEvent.setup(),
    refresh: () => {
      view.rerender(ui())
    },
  }
}

/** Opens the editor from the list, with real browser history behind it. */
async function openEditorFromList() {
  window.history.replaceState(null, '', '/habits')
  const user = userEvent.setup()
  render(
    <BrowserRouter>
      <AllTheProviders initialAuthState={{ isAuthenticated: true, isLoading: false }}>
        <LocationDisplay />
        <Routes>
          <Route path="/habits" element={<Link to="/habits/1">Open habit</Link>} />
          <Route path="/habits/:id" element={<HabitDetailPage />} />
          <Route path="/habits/:id/edit" element={<HabitDetailPage />} />
        </Routes>
      </AllTheProviders>
    </BrowserRouter>
  )
  await user.click(screen.getByText('Open habit'))
  await user.click(await screen.findByRole('button', { name: 'Edit' }))
  await screen.findByRole('dialog')
  return user
}

describe('HabitDetailPage', () => {
  const originalOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
  const originalClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
  const originalGetBoundingClientRect = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'getBoundingClientRect'
  )

  beforeEach(async () => {
    vi.clearAllMocks()
    onlineManager.setOnline(true)
    await resetOperationsStoreForTests()
    Object.assign(mockHabit, defaultMockHabit, {
      pets: [{ id: 101, name: 'Tets' }],
      capabilities: {
        can_edit: true,
        can_archive: true,
        can_delete: true,
      },
    })
    habitQueries.useGetHabitsHabitHeatmap.mockReturnValue({
      data: [
        {
          date: '2026-04-08',
          entry_count: 1,
          average_value: 10,
          display_value: 10,
          normalized_intensity: 1,
        },
      ],
      isLoading: false,
    })
    habitsDayApi.getHabitDayEntries.mockResolvedValue({
      habit: mockHabit,
      date: '2026-04-08',
      entries: [{ pet_id: 101, pet_name: 'Tets', value_int: 10, is_current_pet: true }],
    })
    habitsDayApi.putHabitDayEntries.mockResolvedValue({
      habit: mockHabit,
      date: '2026-04-08',
      entries: [{ pet_id: 101, value_int: 10 }],
    })
    habitMutations.updateHabit.mockResolvedValue(mockHabit)
    habitMutations.archiveHabit.mockResolvedValue(mockHabit)
    habitMutations.restoreHabit.mockResolvedValue(mockHabit)
    habitMutations.deleteHabit.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    window.history.replaceState(null, '', '/')
    if (originalOffsetWidth) {
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', originalOffsetWidth)
    }
    if (originalClientWidth) {
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', originalClientWidth)
    }
    if (originalGetBoundingClientRect) {
      Object.defineProperty(
        HTMLElement.prototype,
        'getBoundingClientRect',
        originalGetBoundingClientRect
      )
    }
  })

  it('renders breadcrumbs, activity help, and the per-pet section', async () => {
    const { user } = renderHabitDetail()

    expect(screen.getByRole('link', { name: 'Habits' })).toHaveAttribute('href', '/habits')
    expect(screen.getByRole('heading', { name: 'test', level: 1 })).toBeInTheDocument()
    expect(screen.queryByText('Activity')).not.toBeInTheDocument()
    // The Details card was replaced by the per-pet breakdown.
    expect(screen.queryByText('Details')).not.toBeInTheDocument()
    expect(screen.queryByText('Tracking type: Numeric scale (1-10)')).not.toBeInTheDocument()
    expect(screen.getByText('By pet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', {
        name: /each square is one day\. click a day to view or update entries\./i,
      })
    )

    expect(
      await screen.findByText(/each square is one day\. click a day to view or update entries\./i)
    ).toBeInTheDocument()
  })

  it('shows the habit type as read-only in the edit dialog', async () => {
    renderHabitDetail('/habits/1/edit')

    const typeInput = await screen.findByLabelText('Tracking type')

    expect(typeInput).toHaveValue('Numeric scale')
    expect(typeInput).toHaveAttribute('readonly')
  })

  it('opens the day dialog from the log today button', async () => {
    const { user } = renderHabitDetail()

    await user.click(screen.getByRole('button', { name: 'Log today' }))

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(habitsDayApi.getHabitDayEntries).toHaveBeenCalled()
  })

  it('refreshes the heatmap and the per-pet summary after saving a day', async () => {
    const invalidateQueries = vi.spyOn(QueryClient.prototype, 'invalidateQueries')
    const { user } = renderHabitDetail()

    await user.click(screen.getByRole('button', { name: 'Log today' }))
    await screen.findByRole('dialog')
    await user.click(await screen.findByRole('button', { name: 'Tets: 9' }))
    await user.click(screen.getByRole('button', { name: 'Save day' }))

    await waitFor(() => {
      expect(habitsDayApi.putHabitDayEntries).toHaveBeenCalled()
    })

    const invalidatedKeys = invalidateQueries.mock.calls.map(([options]) => options?.queryKey?.[0])

    expect(invalidatedKeys).toContain('/habits/1/heatmap')
    // Without the params the invalidation prefix-matches every cached range.
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['/habits/1/pet-summary'] })

    invalidateQueries.mockRestore()
  })

  it('disables the log today button when the habit has no current pets', async () => {
    Object.assign(mockHabit, {
      pet_count: 0,
      pets: [],
    })

    const { user } = renderHabitDetail()
    const trackButton = screen.getByRole('button', { name: 'Log today' })

    expect(trackButton).toBeDisabled()
    await user.click(trackButton)

    expect(habitsDayApi.getHabitDayEntries).not.toHaveBeenCalled()
  })

  it('requests up to two years of heatmap data and does not render future days', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-04-10T01:00:00Z'))
    Object.assign(mockHabit, {
      timezone: 'America/Los_Angeles',
    })

    renderHabitDetail()

    expect(habitQueries.useGetHabitsHabitHeatmap).toHaveBeenCalledWith(
      1,
      { end_date: '2026-04-09', weeks: 104 },
      { query: { enabled: true } }
    )
    expect(screen.getByTitle('2026-04-09: No entries')).toBeInTheDocument()
    expect(screen.queryByTitle('2026-04-10: No entries')).not.toBeInTheDocument()
    expect(screen.queryByTitle('2026-04-11: No entries')).not.toBeInTheDocument()
  })

  it('uses softer neutral styling for empty days in light theme', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-04-10T12:00:00Z'))

    renderHabitDetail()

    const emptyDay = screen.getByTitle('2026-04-10: No entries')

    expect(emptyDay).toHaveClass('border-zinc-200')
    expect(emptyDay).toHaveClass('bg-zinc-100/80')
    expect(emptyDay).toHaveClass('dark:border-zinc-800')
    expect(emptyDay).toHaveClass('dark:bg-zinc-900/80')
  })

  it('falls back to viewport width when container measurement collapses', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-04-10T12:00:00Z'))

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 1280,
    })
    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      get() {
        return 1280
      },
    })

    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get() {
        return 74
      },
    })
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get() {
        return 74
      },
    })
    HTMLElement.prototype.getBoundingClientRect = function () {
      return {
        width: 74,
        height: 100,
        top: 0,
        left: 0,
        right: 74,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON() {
          return {}
        },
      }
    }

    renderHabitDetail()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(32)
    })

    expect(screen.getByTitle('2026-04-09: No entries')).toBeInTheDocument()
  })

  it('supports the edit deep link and returns to the detail route when the dialog closes', async () => {
    const { user } = renderHabitDetail('/habits/1/edit')

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Edit habit')).toBeInTheDocument()
    expect(screen.getByTestId('location-display')).toHaveTextContent('/habits/1/edit')

    await user.click(screen.getByRole('button', { name: /close/i }))

    await waitFor(() => {
      expect(screen.getByTestId('location-display')).toHaveTextContent('/habits/1')
    })
  })

  it('stays on the habit after saving an edit opened from the list', async () => {
    const user = await openEditorFromList()
    // Counted, because jsdom merges two quick steps that a browser adds up.
    const historySteps = vi.spyOn(window.history, 'go')

    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.getByTestId('location-display').textContent).toBe('/habits/1')
    })

    expect(historySteps).toHaveBeenCalledTimes(1)
  })

  it('keeps the editor open until an in-flight save finishes, then stays on the habit', async () => {
    let finishSave: (habit: typeof mockHabit) => void = () => undefined
    habitMutations.updateHabit.mockReturnValue(
      new Promise((resolve) => {
        finishSave = resolve
      })
    )
    const user = await openEditorFromList()

    const historySteps = vi.spyOn(window.history, 'go')

    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: 'Edit habit' })).toBeVisible()
    expect(historySteps).not.toHaveBeenCalled()

    finishSave(mockHabit)
    await waitFor(() => {
      expect(screen.getByTestId('location-display').textContent).toBe('/habits/1')
    })

    expect(historySteps).toHaveBeenCalledTimes(1)
    historySteps.mockRestore()
  })

  it('preserves the open draft when a timezone change loads another heatmap', async () => {
    const { refresh, user } = renderHabitDetail('/habits/1/edit')
    const name = await screen.findByLabelText('Habit name')
    await user.clear(name)
    await user.type(name, 'Draft habit name')

    mockHabit = { ...mockHabit, timezone: 'Asia/Ho_Chi_Minh' }
    habitQueries.useGetHabitsHabitHeatmap.mockReturnValue({ data: undefined, isLoading: true })
    refresh()

    expect(screen.getByLabelText('Habit name')).toHaveValue('Draft habit name')
  })

  it.each([
    { action: 'Archive', title: 'Discard changes?', mutate: habitMutations.archiveHabit },
    { action: 'Delete', title: 'Delete habit?', mutate: habitMutations.deleteHabit },
  ])('retains the draft when canceling $action', async ({ action, title, mutate }) => {
    const { user } = renderHabitDetail('/habits/1/edit')
    const editor = await screen.findByRole('dialog', { name: 'Edit habit' })
    const name = within(editor).getByLabelText('Habit name')
    await user.clear(name)
    await user.type(name, 'Draft habit name')
    await user.click(within(editor).getByRole('button', { name: action }))

    const confirmation = await screen.findByRole('alertdialog', { name: title })
    expect(confirmation).toHaveTextContent('Your unsaved changes will be lost.')
    await user.click(within(confirmation).getByRole('button', { name: 'Cancel' }))

    expect(screen.getByRole('dialog', { name: 'Edit habit' })).toBeVisible()
    expect(name).toHaveValue('Draft habit name')
    expect(mutate).not.toHaveBeenCalled()
  })

  it.each([
    { label: 'pristine online', editedBeforeRefresh: false, online: true },
    { label: 'dirty online', editedBeforeRefresh: true, online: true },
    { label: 'dirty offline', editedBeforeRefresh: true, online: false },
  ])(
    'saves against the version used by a $label draft',
    async ({ editedBeforeRefresh, online }) => {
      const originalVersion = new Date().toISOString()
      const refreshedVersion = new Date(Date.parse(originalVersion) + 1000).toISOString()
      mockHabit = {
        ...mockHabit,
        updated_at: originalVersion,
        reminder_enabled: true,
        reminder_time: '20:00',
      }
      const { refresh, user } = renderHabitDetail('/habits/1/edit')
      const name = await screen.findByLabelText('Habit name')
      if (editedBeforeRefresh) {
        await user.clear(name)
        await user.type(name, 'Dinner meds')
      }

      mockHabit = { ...mockHabit, updated_at: refreshedVersion, reminder_time: '21:30' }
      refresh()

      if (!editedBeforeRefresh) {
        await user.clear(name)
        await user.type(name, 'Dinner meds')
      }

      const reminderTime = editedBeforeRefresh ? '20:00' : '21:30'
      const baseVersion = editedBeforeRefresh ? originalVersion : refreshedVersion
      expect(screen.getByDisplayValue(reminderTime)).toBeVisible()
      act(() => {
        onlineManager.setOnline(online)
      })
      await user.click(screen.getByRole('button', { name: 'Save changes' }))

      if (online) {
        await waitFor(() => {
          expect(habitMutations.updateHabit).toHaveBeenCalledWith({
            habit: 1,
            data: { name: 'Dinner meds', base_version: baseVersion },
          })
        })
      } else {
        await waitFor(async () => {
          expect(await listOperations()).toMatchObject([
            {
              baseVersion,
              payload: { data: { name: 'Dinner meds' } },
            },
          ])
        })
      }
    }
  )

  it('submits the selected square value mode from the edit dialog', async () => {
    const { user } = renderHabitDetail('/habits/1/edit')

    expect(await screen.findByRole('dialog')).toBeInTheDocument()

    const squareValueSelect = screen.getAllByRole('combobox').at(1)
    if (!squareValueSelect) {
      throw new Error('Square value select was not found.')
    }
    await user.click(squareValueSelect)
    await user.click(await screen.findByRole('option', { name: 'Sum of scores' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(habitMutations.updateHabit).toHaveBeenCalledWith({
        habit: 1,
        data: { day_summary_mode: 'sum' },
      })
    })

    await waitFor(() => {
      expect(screen.getByTestId('location-display')).toHaveTextContent('/habits/1')
    })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('disables Archive and Delete offline but keeps queued Save available', async () => {
    const { user } = renderHabitDetail('/habits/1/edit')
    const editor = within(await screen.findByRole('dialog', { name: 'Edit habit' }))
    await user.type(editor.getByLabelText('Habit name'), ' draft')
    act(() => {
      onlineManager.setOnline(false)
    })
    expect(editor.getByRole('button', { name: 'Archive' })).toBeDisabled()
    expect(editor.getByRole('button', { name: 'Delete' })).toBeDisabled()
    expect(editor.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })

  it('queues habit edits while offline', async () => {
    onlineManager.setOnline(false)

    const { user } = renderHabitDetail('/habits/1/edit')

    expect(await screen.findByRole('dialog')).toBeInTheDocument()

    const nameInput = screen.getByLabelText('Habit name')
    await user.clear(nameInput)
    await user.type(nameInput, 'Dinner meds')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(async () => {
      const operations = await listOperations()
      expect(operations).toHaveLength(1)
      expect(operations[0]).toMatchObject({
        entityType: 'habit',
        entityId: 1,
        operation: 'update',
        status: 'pending',
        payload: {
          kind: 'habit-update',
          habitId: 1,
          data: { name: 'Dinner meds' },
        },
      })
    })

    expect(habitMutations.updateHabit).not.toHaveBeenCalled()
    await waitFor(() => {
      expect(screen.getByTestId('location-display')).toHaveTextContent('/habits/1')
    })
  })

  it('reopens queued settings and pets and keeps the original version when undoing a rename', async () => {
    onlineManager.setOnline(false)
    const version = new Date().toISOString()
    const originalName = mockHabit.name
    mockHabit = { ...mockHabit, updated_at: version }
    const first = renderHabitDetail('/habits/1/edit')
    const input = await screen.findByLabelText('Habit name')
    await first.user.clear(input)
    await first.user.type(input, 'Dinner meds')
    await first.user.click(screen.getByRole('checkbox', { name: 'Tets' }))
    await first.user.click(screen.getByRole('checkbox', { name: 'Milo' }))
    await first.user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(await listOperations()).toMatchObject([
      {
        baseVersion: version,
        payload: { data: { name: 'Dinner meds', pet_ids: [202] } },
      },
    ])
    first.unmount()

    mockHabit = { ...mockHabit, updated_at: new Date(Date.parse(version) + 1000).toISOString() }
    const second = renderHabitDetail('/habits/1/edit')
    const reopened = await screen.findByLabelText('Habit name')
    expect(reopened).toHaveValue('Dinner meds')
    expect(screen.getByRole('checkbox', { name: 'Milo' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Tets' })).not.toBeChecked()
    await second.user.clear(reopened)
    await second.user.type(reopened, originalName)
    await second.user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(await listOperations()).toMatchObject([
      {
        baseVersion: version,
        payload: { data: { name: originalName, pet_ids: [202] } },
      },
    ])
  })

  it.each(['disconnect', 'conflict', 'failure'])(
    'protects the claimed edit through a replay %s and unlocks after resolution',
    async (outcome) => {
      onlineManager.setOnline(false)
      const payload = {
        kind: 'habit-update',
        habitId: 1,
        data: { name: 'Queued name', pet_ids: [202] },
      }
      const id = await enqueueOperation({
        entityType: 'habit',
        entityId: 1,
        operation: 'update',
        idempotencyKey: 'original-key',
        payload,
      })
      const { user } = renderHabitDetail('/habits/1/edit')
      const input = await screen.findByLabelText('Habit name')
      const save = screen.getByRole('button', { name: 'Save changes' })
      expect(input).toHaveValue('Queued name')
      expect(save).toBeEnabled()
      const claimed = await act(async () =>
        claimPendingOperation(id, isPendingHabitUpdateOperation)
      )
      if (!claimed) throw new Error('Expected a claimed update')
      expect(input).toHaveValue('Queued name')
      expect(screen.getByRole('checkbox', { name: 'Milo' })).toBeChecked()
      expect(save).toBeDisabled()

      await act(async () =>
        handleReplayOperationError(claimed, {
          isAxiosError: true,
          message: 'Replay failed',
          response:
            outcome === 'disconnect' ? undefined : { status: outcome === 'conflict' ? 409 : 422 },
        })
      )
      expect(save).toBeDisabled()
      expect(input).toHaveValue('Queued name')
      if (outcome === 'disconnect') {
        expect(screen.getByText(/waiting to sync/)).toBeVisible()
        await user.click(save)
        expect(await listOperations()).toMatchObject([
          { status: 'pending', attempts: 1, payload, idempotencyKey: 'original-key' },
        ])
        const sent = vi.fn()
        server.use(
          http.put('http://localhost:3000/api/habits/1', async ({ request }) => {
            sent(request.headers.get('Idempotency-Key'), await request.json())
            return HttpResponse.json({ success: true, data: mockHabit })
          })
        )
        act(() => {
          onlineManager.setOnline(true)
        })
        await user.click(await screen.findByRole('button', { name: 'Try again' }))
        await waitFor(() => {
          expect(sent).toHaveBeenCalledWith('original-key', payload.data)
        })
        await waitFor(() => {
          expect(save).toBeEnabled()
        })
        act(() => {
          onlineManager.setOnline(false)
        })
      } else {
        await user.click(screen.getByRole('button', { name: 'View 1 sync issue' }))
        await user.click(await screen.findByTestId('offline-sync-issue-discard'))
      }
      await waitFor(() => {
        expect(save).toBeEnabled()
      })
      expect(input).toHaveValue(mockHabit.name)
      await user.clear(input)
      await user.type(input, 'Next edit')
      await user.click(save)
      await waitFor(async () => {
        expect(await listOperations()).toMatchObject([{ payload: { data: { name: 'Next edit' } } }])
      })
    }
  )

  it('allows creators to change the linked pets from the edit dialog', async () => {
    const { user } = renderHabitDetail('/habits/1/edit')

    expect(await screen.findByRole('dialog')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Tets' }))
    await user.click(screen.getByRole('checkbox', { name: 'Milo' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(habitMutations.updateHabit).toHaveBeenCalledWith({
        habit: 1,
        data: expect.objectContaining({
          pet_ids: [202],
        }),
      })
    })
  })
})
