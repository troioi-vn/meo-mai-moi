import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { render, screen, userEvent } from '@/testing'
import { mockCatType, mockDogType, mockPet } from '@/testing/mocks/data/pets'
import { VaccinationGuide } from './VaccinationGuide'

const cat = { ...mockPet, name: 'Miu', pet_type: mockCatType, birthday_precision: 'day' as const }
const dog = {
  ...cat,
  id: cat.id + 1,
  name: 'Milo',
  pet_type: mockDogType,
  birthday_precision: 'unknown' as const,
}
const question = 'Which vaccines should I ask about?'

describe('VaccinationGuide', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens on demand, starts closed on each visit and shows only the current species', async () => {
    const user = userEvent.setup()
    const { rerender, unmount } = render(<VaccinationGuide pet={cat} />)
    const details = () => screen.getByText(question).closest('details')
    expect(details()).not.toHaveAttribute('open')
    await user.click(screen.getByText(question))
    expect(details()).toHaveAttribute('open')
    expect(screen.getByText(/FVRCP/)).toBeVisible()
    expect(screen.queryByText(/DA2PP/)).toBeNull()

    rerender(<VaccinationGuide pet={dog} />)
    expect(details()).not.toHaveAttribute('open')
    await user.click(screen.getByText(question))
    expect(screen.getByText(/DA2PP/)).toBeVisible()
    expect(screen.queryByText(/FVRCP/)).toBeNull()
    expect(screen.queryByText(/Milo/)).toBeNull()
    unmount()
    render(<VaccinationGuide pet={dog} />)
    expect(details()).not.toHaveAttribute('open')
  })

  it('omits the guide for deceased pets and other species', () => {
    const { rerender } = render(<VaccinationGuide pet={{ ...cat, status: 'deceased' }} />)
    expect(screen.queryByText(question)).toBeNull()
    rerender(<VaccinationGuide pet={{ ...cat, pet_type: { ...mockCatType, slug: 'rabbit' } }} />)
    expect(screen.queryByText(question)).toBeNull()
  })

  it.each([
    ['2026-08-12', '3 days'],
    ['2026-05-30T00:00:00.000Z', '11 weeks'],
    ['2026-02-15', '6 months'],
    ['2025-08-15', '1 year'],
  ])('uses the calendar birthday %s to show %s', (birthday, age) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 7, 15))
    render(<VaccinationGuide pet={{ ...cat, birthday }} />)
    expect(screen.getByText(`Miu is ${age} old.`)).toBeInTheDocument()
  })

  it('leaves out the age for approximate, invalid and future birthdays', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 7, 15))
    const { rerender } = render(
      <VaccinationGuide pet={{ ...cat, birthday_precision: 'month', birthday: '2026-05-01' }} />
    )
    expect(screen.queryByText(/Miu/)).toBeNull()
    for (const birthday of ['2026-02-31', '2026-08-16', '2026', null]) {
      rerender(<VaccinationGuide pet={{ ...cat, birthday, birthday_day: null }} />)
      expect(screen.queryByText(/Miu/)).toBeNull()
    }
  })
})
