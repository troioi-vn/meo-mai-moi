import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, beforeEach, vi } from 'vite-plus/test'
import { AllTheProviders } from '@/testing/providers'
import { HabitDayDialog } from './HabitDayDialog'
import { onlineManager } from '@tanstack/react-query'
import { listOperations, resetOperationsStoreForTests } from '@/offline/operations'
import type { Habit } from '@/api/generated/model'
import { format, parseISO, subDays } from 'date-fns'

const habitsDayApi = vi.hoisted(() => ({
  getHabitDayEntries: vi.fn(),
  putHabitDayEntries: vi.fn(),
}))

vi.mock('@/api/habits-day', () => ({
  getHabitDayEntries: habitsDayApi.getHabitDayEntries,
  putHabitDayEntries: habitsDayApi.putHabitDayEntries,
}))

const baseHabit = {
  id: 1,
  name: 'Test Habit',
  value_type: 'yes_no',
  scale_min: 1,
  scale_max: 10,
  pets: [
    { id: 101, name: 'Milo', photo_url: 'https://example.com/milo.jpg' },
    { id: 102, name: 'Luna', photo_url: null },
  ],
} as unknown as Habit

function renderDialog(habit: Habit = baseHabit, date = '2026-04-08') {
  return render(
    <HabitDayDialog
      habit={habit}
      date={date}
      open={true}
      onOpenChange={() => {}}
      onSaved={() => {}}
    />,
    { wrapper: AllTheProviders }
  )
}

describe('HabitDayDialog', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    onlineManager.setOnline(true)
    await resetOperationsStoreForTests()
  })

  it('renders an avatar for each pet row with photo and fallback initials', async () => {
    habitsDayApi.getHabitDayEntries.mockResolvedValue({
      habit: baseHabit,
      date: '2026-04-08',
      entries: [
        {
          pet_id: 101,
          pet_name: 'Milo',
          pet_photo_url: 'https://example.com/milo.jpg',
          value_int: 1,
          is_current_pet: true,
          has_entry: true,
        },
        {
          pet_id: 102,
          pet_name: 'Luna',
          pet_photo_url: null,
          value_int: null,
          is_current_pet: true,
          has_entry: false,
        },
        {
          pet_id: 103,
          pet_name: 'Oldie',
          pet_photo_url: 'https://example.com/old.jpg',
          value_int: null,
          is_current_pet: false,
          has_entry: false,
        },
      ],
    })

    renderDialog()

    await waitFor(() => {
      expect(habitsDayApi.getHabitDayEntries).toHaveBeenCalled()
    })

    await waitFor(() => {
      expect(screen.getByText('Milo')).toBeInTheDocument()
      expect(screen.getByText('Luna')).toBeInTheDocument()
      expect(screen.getByText('Oldie')).toBeInTheDocument()
    })

    // Avatars are rendered for every row, including historical pets.
    // Radix Avatar shows fallback initials in jsdom (image load is not simulated),
    // so we assert on the initials which are always in the DOM.
    expect(screen.getByText('MI')).toBeInTheDocument()
    expect(screen.getByText('LU')).toBeInTheDocument()
    expect(screen.getByText('OL')).toBeInTheDocument()

    // One avatar per entry (dialog renders in a portal, so query document.body)
    const avatars = document.body.querySelectorAll('[data-slot="avatar"]')
    expect(avatars).toHaveLength(3)

    // Not covered here: that pet_photo_url reaches the <img>. Radix only mounts
    // AvatarImage once the image loads, which jsdom never does, so every row falls
    // back to initials regardless of photo. That path needs a browser-level test.
  })

  it('keeps the pet name truncating and value control on the right', async () => {
    habitsDayApi.getHabitDayEntries.mockResolvedValue({
      habit: baseHabit,
      date: '2026-04-08',
      entries: [
        {
          pet_id: 101,
          pet_name: 'Milo',
          pet_photo_url: null,
          value_int: null,
          is_current_pet: true,
          has_entry: false,
        },
      ],
    })

    renderDialog()

    await waitFor(() => {
      expect(screen.getByText('Milo')).toBeInTheDocument()
    })

    const label = screen.getByText('Milo')
    expect(label.className).toContain('truncate')

    // The control sits beside the name without reserving a fixed-width column.
    expect(screen.getByRole('switch', { name: 'Milo: Yes' })).toBeInTheDocument()
    expect(document.body.querySelector('.w-40')).toBeNull()
  })

  it('shows initials fallback when pet has no photo', async () => {
    habitsDayApi.getHabitDayEntries.mockResolvedValue({
      habit: baseHabit,
      date: '2026-04-08',
      entries: [
        {
          pet_id: 102,
          pet_name: 'Luna',
          pet_photo_url: null,
          value_int: null,
          is_current_pet: true,
          has_entry: false,
        },
      ],
    })

    renderDialog()

    await waitFor(() => {
      expect(screen.getByText('Luna')).toBeInTheDocument()
    })

    expect(screen.getByText('LU')).toBeInTheDocument()
    const avatars = document.body.querySelectorAll('[data-slot="avatar"]')
    expect(avatars).toHaveLength(1)
  })

  describe('quick entry', () => {
    const pets = [
      { pet_id: 101, pet_name: 'Milo', pet_photo_url: null, is_current_pet: true },
      { pet_id: 102, pet_name: 'Luna', pet_photo_url: null, is_current_pet: true },
    ]
    const scaleHabit = {
      ...baseHabit,
      value_type: 'integer_scale',
      scale_min: 1,
      scale_max: 5,
    } as Habit

    // The dialog's day is a fixture, not the clock; yesterday is derived from it.
    const day = '2026-04-08'
    const previousDay = format(subDays(parseISO(day), 1), 'yyyy-MM-dd')

    function mockDays(today: (number | null)[], yesterday: (number | null)[], currentPets = pets) {
      habitsDayApi.getHabitDayEntries.mockImplementation((_habitId: number, date: string) => {
        if (date !== day && date !== previousDay) {
          return Promise.reject(new Error(`unexpected day ${date}`))
        }
        const values = date === day ? today : yesterday
        return Promise.resolve({
          habit: baseHabit,
          date,
          entries: currentPets.map((pet, index) => ({
            ...pet,
            value_int: values[index] ?? null,
            has_entry: values[index] != null,
          })),
        })
      })
      habitsDayApi.putHabitDayEntries.mockResolvedValue({})
    }

    it('queues only edits and keeps both pets in the offline view across saves', async () => {
      const user = userEvent.setup()
      mockDays([2, 3], [])
      const first = renderDialog(scaleHabit)
      await user.click(await screen.findByRole('button', { name: 'Milo: 4' }))
      act(() => {
        onlineManager.setOnline(false)
      })
      await user.click(screen.getByRole('button', { name: 'Save day' }))
      await waitFor(async () => {
        expect((await listOperations())[0]?.payload).toMatchObject({
          entries: [{ pet_id: 101, value_int: 4 }],
          displayEntries: [
            { pet_id: 101, value_int: 4 },
            { pet_id: 102, value_int: 3 },
          ],
        })
      })
      first.unmount()
      renderDialog(scaleHabit)
      expect(await screen.findByRole('button', { name: 'Luna: 3' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
      await user.click(screen.getByRole('button', { name: 'Luna: 5' }))
      await user.click(screen.getByRole('button', { name: 'Save day' }))
      await waitFor(async () => {
        expect(await listOperations()).toMatchObject([
          {
            payload: {
              entries: [
                { pet_id: 101, value_int: 4 },
                { pet_id: 102, value_int: 5 },
              ],
            },
          },
        ])
      })
    })

    it('turns every pet on and off with the all pets switch', async () => {
      mockDays([null, null], [])
      const user = userEvent.setup()
      renderDialog()

      await user.click(await screen.findByRole('switch', { name: 'All pets' }))
      expect(screen.getByRole('switch', { name: 'Milo: Yes' })).toBeChecked()
      expect(screen.getByRole('switch', { name: 'Luna: Yes' })).toBeChecked()

      await user.click(screen.getByRole('switch', { name: 'All pets' }))
      expect(screen.getByRole('switch', { name: 'Milo: Yes' })).not.toBeChecked()
    })

    it('picks a scale value with one tap and clears it with a second', async () => {
      mockDays([null, null], [])
      const user = userEvent.setup()
      renderDialog(scaleHabit)

      const four = await screen.findByRole('button', { name: 'Milo: 4' })
      await user.click(four)
      expect(four).toHaveAttribute('aria-pressed', 'true')

      await user.click(four)
      expect(four).toHaveAttribute('aria-pressed', 'false')
    })

    it('keeps edited scores across an unchanged refresh', async () => {
      mockDays([2, 3], [1, 1])
      const user = userEvent.setup()
      renderDialog(scaleHabit)

      await user.click(await screen.findByRole('button', { name: 'Milo: 4' }))
      expect(await screen.findAllByText('yesterday 1')).toHaveLength(2)
      act(() => {
        onlineManager.setOnline(false)
      })
      await waitFor(() => {
        expect(screen.queryByText('yesterday 1')).not.toBeInTheDocument()
      })
      expect(screen.getByRole('button', { name: 'Milo: 4' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
      expect(screen.getByRole('button', { name: 'Luna: 3' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )

      mockDays([2, 3], [1, 1])
      act(() => {
        onlineManager.setOnline(true)
      })
      await waitFor(() => {
        expect(screen.getAllByText('yesterday 1')).toHaveLength(2)
      })
      expect(screen.getByRole('button', { name: 'Milo: 4' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )

      await user.click(screen.getByRole('button', { name: 'Save day' }))
      await waitFor(() => {
        expect(habitsDayApi.putHabitDayEntries).toHaveBeenCalledWith(1, day, {
          entries: [{ pet_id: 101, value_int: 4 }],
        })
      })
    })

    it.each([
      { label: 'score changed on the server', removed: false },
      { label: 'pet removed', removed: true },
    ])('preserves edits until an explicit reload when a $label', async ({ removed }) => {
      mockDays([2, 3], [])
      const user = userEvent.setup()
      renderDialog(scaleHabit)

      await user.click(await screen.findByRole('button', { name: 'Milo: 4' }))
      await user.click(screen.getByRole('button', { name: 'Luna: 4' }))
      act(() => {
        onlineManager.setOnline(false)
      })
      if (removed) mockDays([3], [], pets.slice(1))
      else mockDays([5, 3], [])
      act(() => {
        onlineManager.setOnline(true)
      })

      expect(await screen.findByRole('alert')).toHaveTextContent('Reload before saving.')
      expect(screen.getByRole('button', { name: 'Milo: 4' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
      expect(screen.getByRole('button', { name: 'Save day' })).toBeDisabled()
      await user.click(screen.getByRole('button', { name: 'Reload and discard edits' }))

      if (removed) expect(screen.queryByRole('button', { name: 'Milo: 4' })).not.toBeInTheDocument()
      else
        expect(screen.getByRole('button', { name: 'Milo: 5' })).toHaveAttribute(
          'aria-pressed',
          'true'
        )
      expect(screen.getByRole('button', { name: 'Luna: 3' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
      expect(screen.getByRole('button', { name: 'Save day' })).toBeEnabled()
    })

    it('requires a successful retry before saving after an online refresh fails', async () => {
      mockDays([2, 3], [])
      const user = userEvent.setup()
      renderDialog(scaleHabit)

      await user.click(await screen.findByRole('button', { name: 'Milo: 4' }))
      act(() => {
        onlineManager.setOnline(false)
      })
      habitsDayApi.getHabitDayEntries.mockRejectedValue(new Error('Temporary connection failure'))
      act(() => {
        onlineManager.setOnline(true)
      })
      const retry = await screen.findByRole('button', { name: 'Try again' })
      expect(screen.getByRole('button', { name: 'Save day' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Milo: 4' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )

      mockDays([2, 3], [])
      await user.click(retry)
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Save day' })).toBeEnabled()
      })
      expect(screen.getByRole('button', { name: 'Milo: 4' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
    })

    it("shows yesterday's values and copies them into empty rows only", async () => {
      mockDays([null, 2], [3, 5])
      const user = userEvent.setup()
      renderDialog(scaleHabit)

      expect(await screen.findByText('yesterday 3')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Same as yesterday' }))

      expect(screen.getByRole('button', { name: 'Milo: 3' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
      // Luna already had a value for the day, so it is kept.
      expect(screen.getByRole('button', { name: 'Luna: 2' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )

      await user.click(screen.getByRole('button', { name: 'Save day' }))
      await waitFor(() => {
        expect(habitsDayApi.putHabitDayEntries).toHaveBeenCalledWith(1, day, {
          entries: [{ pet_id: 101, value_int: 3 }],
        })
      })
    })

    it("does not offer yesterday's score once the scale no longer allows it", async () => {
      mockDays([null, null], [5, 2])
      renderDialog({ ...scaleHabit, scale_max: 3 })

      expect(await screen.findByText('yesterday 2')).toBeInTheDocument()
      expect(screen.queryByText('yesterday 5')).not.toBeInTheDocument()
    })

    it('marks only a recorded Yes as done yesterday', async () => {
      mockDays([null, null], [1, 0])
      renderDialog()

      expect(await screen.findAllByText('done yesterday')).toHaveLength(1)
    })
  })
})
