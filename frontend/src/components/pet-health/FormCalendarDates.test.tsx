import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, renderWithRouter, screen, waitFor } from '@/testing'
import i18n from '@/i18n'
import { VaccinationForm } from './vaccinations/VaccinationForm'
import { WeightForm } from './weights/WeightForm'

describe('health form calendar dates', () => {
  afterEach(() => {
    act(() => {
      onlineManager.setOnline(true)
    })
    vi.restoreAllMocks()
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it.each(['reconnect', 'remove'])(
    'holds a dog photo across disconnection until %s',
    async (action) => {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
      const onSubmit = vi.fn().mockResolvedValue(undefined)
      const { user, container } = renderWithRouter(
        <VaccinationForm
          species="dog"
          initial={{ vaccine_name: 'DHPP' }}
          onSubmit={onSubmit}
          onCancel={vi.fn()}
        />
      )
      const input = container.querySelector<HTMLInputElement>('input[type=file]')!
      const photo = new File(['photo'], 'card.png', { type: 'image/png' })
      const save = screen.getByRole('button', { name: 'Save' })
      act(() => {
        onlineManager.setOnline(false)
      })
      expect(screen.getByRole('button', { name: 'Attach photo' })).toBeDisabled()
      expect(input).toBeDisabled()
      expect(save).toBeEnabled()
      act(() => {
        onlineManager.setOnline(true)
      })
      await user.upload(input, photo)
      act(() => {
        onlineManager.setOnline(false)
      })
      expect(save).toBeDisabled()
      await user.click(save)
      expect(onSubmit).not.toHaveBeenCalled()
      if (action === 'reconnect') {
        act(() => {
          onlineManager.setOnline(true)
        })
      } else {
        await user.click(screen.getByRole('button', { name: 'Remove selected photo' }))
      }
      await user.click(save)
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          vaccine_name: 'DHPP',
          photo: action === 'reconnect' ? photo : undefined,
        })
      )
    }
  )

  it.each([true, false])('only explains reminders for active doses (completed %s)', (completed) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2025-04-01T14:00:00Z'))
    renderWithRouter(
      <VaccinationForm
        completed={completed}
        initial={{ vaccine_name: 'DHPP', due_at: '2025-04-01' }}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />
    )
    expect(screen.getByText('When did the vet say to come back?')).toHaveTextContent('(optional)')
    expect(
      Boolean(
        screen.queryByText(/owners and editors can get one reminder up to 3 days before the date/i)
      )
    ).toBe(!completed)
  })

  it.each([
    ['ru', '1', 'неделя', 'месяц', 'год'],
    ['ru', '2', 'недели', 'месяца', 'года'],
    ['ru', '11', 'недель', 'месяцев', 'лет'],
    ['uk', '21', 'тиждень', 'місяць', 'рік'],
    ['es', '1', 'semana', 'mes', 'año'],
    ['vi', '3', 'tuần', 'tháng', 'năm'],
    ['en', '1', 'week', 'month', 'year'],
  ])('inflects interval units in %s for %s', async (locale, amount, weeks, months, years) => {
    try {
      await i18n.changeLanguage(locale)
      renderWithRouter(<VaccinationForm onSubmit={vi.fn()} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByText(i18n.t('pets:vaccinations.form.useInterval')))
      fireEvent.change(screen.getByLabelText(i18n.t('pets:vaccinations.form.interval')), {
        target: { value: amount },
      })
      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        weeks,
        months,
        years,
      ])
    } finally {
      await act(() => i18n.changeLanguage('en'))
    }
  })

  it('rejects an invalid interval and restores the saved date on cancel', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2025-04-01T14:00:00Z'))
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const { user } = renderWithRouter(
      <VaccinationForm
        initial={{ vaccine_name: 'DHPP', due_at: '2025-04-02' }}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />
    )
    await user.click(screen.getByText('Use an interval'))
    await user.type(screen.getByLabelText('Interval'), '0')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText(/enter a positive whole number/i)).toBeVisible()
    expect(onSubmit).not.toHaveBeenCalled()
    await user.click(screen.getAllByRole('button', { name: 'Cancel' })[0]!)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ due_at: '2025-04-02' }))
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
  ])('defaults to today in %s', async (timeZone, instant, expectedDate) => {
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
    await waitFor(() => {
      expect(saveVaccination).toHaveBeenCalledWith(
        expect.objectContaining({ administered_at: expectedDate })
      )
    })
  })

  it.each([
    ['2025-02-25', 'weeks', '2025-03-11', '2'],
    ['2025-01-31', 'months', '2025-02-28', '1'],
    ['2024-02-29', 'years', '2025-02-28', '1'],
  ])('counts %s by calendar %s in New York', async (administeredAt, unit, dueAt, interval) => {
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
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ due_at: dueAt }))
    })
  })

  it('suggests dog names in the active language and keeps a custom name', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    renderWithRouter(<VaccinationForm species="dog" onSubmit={onSubmit} onCancel={vi.fn()} />)
    const field = screen.getByLabelText<HTMLInputElement>('Vaccine')
    const names = Array.from(field.list?.options ?? [], (option) => option.value)
    expect(names).toContain('DHPP (DAPP)')
    expect(names).not.toContain('FVRCP')
    fireEvent.change(field, { target: { value: 'Dại + DHPP' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ vaccine_name: 'Dại + DHPP', due_at: null })
      )
    })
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
