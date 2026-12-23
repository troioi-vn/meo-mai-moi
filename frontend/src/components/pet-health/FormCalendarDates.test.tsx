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

  it('leaves the next date blank even when the date given changes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2025-04-01T12:00:00Z'))
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const { user } = renderWithRouter(
      <VaccinationForm
        initial={{ vaccine_name: 'Rabies', administered_at: '2025-02-25' }}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />
    )

    await user.click(screen.getByRole('button', { name: 'February 25, 2025' }))
    await user.click(screen.getByRole('button', { name: /February 28/ }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ administered_at: '2025-02-28', due_at: null })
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
    ['2025-02-25', 'weeks', '2025-03-11', '2'],
    ['2025-01-31', 'months', '2025-02-28', '1'],
    ['2024-02-29', 'years', '2025-02-28', '1'],
  ])('counts %s by calendar %s in New York', (administeredAt, unit, dueAt, interval) => {
    vi.stubEnv('TZ', 'America/New_York')
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    renderWithRouter(
      <VaccinationForm
        initial={{ vaccine_name: 'Rabies', administered_at: administeredAt }}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />
    )
    fireEvent.click(screen.getByText('Use an interval'))
    expect(screen.getByLabelText('Interval')).toHaveValue('')
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: unit } })
    fireEvent.change(screen.getByLabelText('Interval'), { target: { value: interval } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ due_at: dueAt }))
  })

  it('suggests dog names in the active language and keeps a custom name', () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    renderWithRouter(<VaccinationForm species="dog" onSubmit={onSubmit} onCancel={vi.fn()} />)
    const field = screen.getByLabelText<HTMLInputElement>('Vaccine')
    const names = Array.from(field.list?.options ?? [], (option) => option.value)
    expect(names).toContain('DHPP (DAPP)')
    expect(names).not.toContain('FVRCP')
    fireEvent.change(field, { target: { value: 'Dại + DHPP' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ vaccine_name: 'Dại + DHPP', due_at: null })
    )
  })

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

      await user.click(screen.getByText('Use an interval'))
      fireEvent.change(screen.getByLabelText('Interval'), { target: { value: '1' } })
      await user.click(screen.getByRole('button', { name: 'Save' }))
      expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ due_at: '2025-03-24' }))
    }
  )
})
