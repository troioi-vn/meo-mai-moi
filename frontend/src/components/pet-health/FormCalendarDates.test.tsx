import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { fireEvent, renderWithRouter, screen } from '@/testing'
import { VaccinationForm } from './vaccinations/VaccinationForm'
import { WeightForm } from './weights/WeightForm'

describe('health form calendar dates', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('can clear the due date after correcting the administration date', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2025-04-01T12:00:00Z'))
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const { user } = renderWithRouter(
      <VaccinationForm
        initial={{
          vaccine_name: 'Rabies',
          administered_at: '2025-02-24',
          due_at: '2025-02-25',
        }}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />
    )

    await user.click(screen.getByRole('button', { name: 'February 24, 2025' }))
    await user.click(screen.getByRole('button', { name: /February 26/ }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Clear due date' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ administered_at: '2025-02-26', due_at: null })
    )
  })

  it('updates an automatic schedule when the administration date crosses the anniversary', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2025-04-01T12:00:00Z'))
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const { user } = renderWithRouter(
      <VaccinationForm
        initial={{ vaccine_name: 'Rabies', administered_at: '2025-02-25' }}
        petBirthday="2024-08-30"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />
    )

    await user.click(screen.getByRole('button', { name: 'February 25, 2025' }))
    await user.click(screen.getByRole('button', { name: /February 28/ }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ administered_at: '2025-02-28', due_at: '2026-02-21' })
    )
  })

  it.each([
    ['Asia/Ho_Chi_Minh', '2025-02-18T18:00:00Z', '2025-02-19'],
    ['America/Los_Angeles', '2025-02-19T02:00:00Z', '2025-02-18'],
  ])('defaults to today in %s', (timeZone, instant, expectedDate) => {
    vi.stubEnv('TZ', timeZone)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(instant))

    const saveWeight = vi.fn().mockResolvedValue(undefined)
    const weightForm = renderWithRouter(
      <WeightForm initial={{ weight_kg: 4 }} onSubmit={saveWeight} onCancel={vi.fn()} />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(saveWeight).toHaveBeenCalledWith(expect.objectContaining({ record_date: expectedDate }))
    weightForm.unmount()

    const saveVaccination = vi.fn().mockResolvedValue(undefined)
    renderWithRouter(
      <VaccinationForm
        initial={{ vaccine_name: 'Rabies' }}
        onSubmit={saveVaccination}
        onCancel={vi.fn()}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(saveVaccination).toHaveBeenCalledWith(
      expect.objectContaining({ administered_at: expectedDate })
    )
  })

  it.each([
    ['2025-02-25', '2024-11-15', '2025-03-18', '1'],
    ['2025-01-25', '2024-08-01T00:00:00.000000Z', '2025-02-18', '1'],
    ['2025-02-01', '2024-08-30', '2025-02-22', '1'],
    ['2025-02-28', '2024-08-30', '2026-02-21', '12'],
  ])(
    'calculates the booster date for %s in New York',
    (administeredAt, birthday, dueAt, interval) => {
      vi.stubEnv('TZ', 'America/New_York')
      const onSubmit = vi.fn().mockResolvedValue(undefined)
      renderWithRouter(
        <VaccinationForm
          initial={{ vaccine_name: 'Rabies', administered_at: administeredAt }}
          petBirthday={birthday}
          onSubmit={onSubmit}
          onCancel={vi.fn()}
        />
      )
      expect(screen.getByDisplayValue(interval)).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ due_at: dueAt }))
    }
  )

  it.each([
    ['2025-03-18', '2025-03-18'],
    ['2025-03-18T00:00:00.000000Z', '2025-03-18'],
    ['', null],
  ])(
    'preserves the saved due date %j when correcting the administration date',
    async (storedDueAt, expectedDueAt) => {
      vi.stubEnv('TZ', 'America/Los_Angeles')
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2025-04-01T12:00:00Z'))
      const onSubmit = vi.fn().mockResolvedValue(undefined)
      const { user } = renderWithRouter(
        <VaccinationForm
          initial={{
            vaccine_name: 'Rabies',
            administered_at: '2025-02-25T00:00:00.000000Z',
            due_at: storedDueAt,
          }}
          onSubmit={onSubmit}
          onCancel={vi.fn()}
        />
      )
      await user.click(screen.getByRole('button', { name: 'February 25, 2025' }))
      await user.click(screen.getByRole('button', { name: /February 24/ }))
      await user.click(screen.getByRole('button', { name: 'Save' }))
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ administered_at: '2025-02-24', due_at: expectedDueAt })
      )

      fireEvent.change(screen.getByDisplayValue('12'), { target: { value: '1' } })
      await user.click(screen.getByRole('button', { name: 'Save' }))
      expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ due_at: '2025-03-17' }))
    }
  )
})
