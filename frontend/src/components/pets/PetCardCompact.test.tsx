import { screen, fireEvent } from '@testing-library/react'
import { renderWithRouter } from '@/testing'
import { PetCardCompact } from './PetCardCompact'
import type { Pet, PetType } from '@/types/pet'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { useVaccinations } from '@/hooks/useVaccinations'

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  }
})

// Mock useVaccinations to avoid API calls and facilitate testing status badges
vi.mock('@/hooks/useVaccinations', () => ({
  useVaccinations: vi.fn(),
}))

const mockPetType: PetType = {
  id: 1,
  name: 'Cat',
  slug: 'cat',
  description: 'Feline companions',
  is_active: true,
  is_system: true,
  display_order: 1,
  placement_requests_allowed: true,
  created_at: '2023-01-01T00:00:00Z',
  updated_at: '2023-01-01T00:00:00Z',
}

const mockPet: Pet = {
  id: 1,
  name: 'Fluffy',
  birthday: '2020-01-01',
  country: 'VN',
  state: '',
  city: 'Hanoi',
  address: '',
  description: 'A lovely cat',
  user_id: 1,
  pet_type_id: 1,
  status: 'active',
  created_at: '2023-01-01T00:00:00Z',
  updated_at: '2023-01-01T00:00:00Z',
  pet_type: mockPetType,
  user: {
    id: 1,
    name: 'John Doe',
    email: 'john@example.com',
  },
  placement_requests: [],
}

describe('PetCardCompact', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ;(useVaccinations as any).mockReturnValue({
      items: [],
      loading: false,
      error: null,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders pet information correctly', () => {
    renderWithRouter(<PetCardCompact pet={mockPet} />)

    expect(screen.getByText('Fluffy')).toBeInTheDocument()
    // Age formatting is tested in formatPetAge tests
  })

  it('navigates to pet profile when clicked', () => {
    renderWithRouter(<PetCardCompact pet={mockPet} />)

    fireEvent.click(screen.getByTestId('pet-card-compact-1'))

    expect(mockNavigate).toHaveBeenCalledWith('/pets/1')
  })

  it('toggles selection instead of navigating in selection mode', () => {
    const onToggleSelect = vi.fn()

    renderWithRouter(
      <PetCardCompact
        pet={mockPet}
        selectionMode
        selected={false}
        selectable
        onToggleSelect={onToggleSelect}
      />
    )

    fireEvent.click(screen.getByTestId('pet-card-compact-1'))

    expect(onToggleSelect).toHaveBeenCalledTimes(1)
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('toggles selection with the keyboard in selection mode', () => {
    const onToggleSelect = vi.fn()

    renderWithRouter(
      <PetCardCompact pet={mockPet} selectionMode selectable onToggleSelect={onToggleSelect} />
    )

    const card = screen.getByTestId('pet-card-compact-1')
    card.focus()
    fireEvent.keyDown(card, { key: 'Enter' })

    expect(card).toHaveFocus()
    expect(onToggleSelect).toHaveBeenCalledTimes(1)
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('enters selection on long press without navigating', () => {
    vi.useFakeTimers()
    const onLongPressEnterSelection = vi.fn()

    renderWithRouter(
      <PetCardCompact
        pet={mockPet}
        selectable
        onLongPressEnterSelection={onLongPressEnterSelection}
      />
    )

    const card = screen.getByTestId('pet-card-compact-1')
    fireEvent.pointerDown(card)
    vi.advanceTimersByTime(500)
    fireEvent.pointerUp(card)
    fireEvent.click(card)

    expect(onLongPressEnterSelection).toHaveBeenCalledTimes(1)
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('suppresses the browser context menu when long-press selection is available', () => {
    renderWithRouter(
      <PetCardCompact pet={mockPet} selectable onLongPressEnterSelection={vi.fn()} />
    )

    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    screen.getByTestId('pet-card-compact-1').dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
  })

  it('shows lost status badge when pet status is lost', () => {
    const lostPet = {
      ...mockPet,
      status: 'lost' as const,
    }

    renderWithRouter(<PetCardCompact pet={lostPet} />)

    expect(screen.getByText('Lost')).toBeInTheDocument()
  })

  it('shows fulfilled badge when pet has fulfilled placement requests', () => {
    const fulfilledPet = {
      ...mockPet,
      placement_requests: [
        {
          id: 1,
          pet_id: 1,
          user_id: 1,
          request_type: 'adoption',
          status: 'fulfilled',
        },
      ],
    }

    renderWithRouter(<PetCardCompact pet={fulfilledPet} />)

    expect(screen.getByText('Fulfilled')).toBeInTheDocument()
  })

  it('applies grayscale to image when pet is deceased', () => {
    const deceasedPet = {
      ...mockPet,
      status: 'deceased' as const,
    }

    const { container } = renderWithRouter(<PetCardCompact pet={deceasedPet} />)

    const img = container.querySelector('img')
    expect(img).toHaveClass('grayscale')
  })

  it('shows an archived badge without grayscale when pet is archived', () => {
    const archivedPet = {
      ...mockPet,
      status: 'archived' as const,
    }

    const { container } = renderWithRouter(<PetCardCompact pet={archivedPet} />)

    expect(screen.getByText('Archived')).toBeInTheDocument()
    expect(container.querySelector('img')).not.toHaveClass('grayscale')
  })

  it('renders male icon for male pet', () => {
    const malePet = {
      ...mockPet,
      sex: 'male' as const,
    }

    const { container } = renderWithRouter(<PetCardCompact pet={malePet} />)

    // Check for Mars icon (lucide-react)
    const icon = container.querySelector('svg.text-blue-500')
    expect(icon).toBeInTheDocument()
  })

  it('renders female icon for female pet', () => {
    const femalePet = {
      ...mockPet,
      sex: 'female' as const,
    }

    const { container } = renderWithRouter(<PetCardCompact pet={femalePet} />)

    // Check for Venus icon (lucide-react)
    const icon = container.querySelector('svg.text-pink-500')
    expect(icon).toBeInTheDocument()
  })

  it('abbreviates the age visually and keeps the full age for screen readers', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2022-05-15T12:00:00Z'))
    renderWithRouter(<PetCardCompact pet={mockPet} />)
    expect(screen.getByText('2y 4m')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('button', { name: /2 years 4 months/ })).toBeInTheDocument()
  })

  it.each([
    ['2028-11-30', 'Overdue'],
    ['2028-12-31', 'Due soon'],
    ['2029-01-01', null],
    [undefined, null],
  ])('only flags overdue and near dates on the photo (%s)', (due_at, label) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2028-12-01T12:00:00Z'))
    vi.mocked(useVaccinations, { partial: true }).mockReturnValue({
      items: [{ id: 1, vaccine_name: 'Rabies', due_at, is_overdue: label === 'Overdue' }],
      loading: false,
    })
    renderWithRouter(<PetCardCompact pet={mockPet} />)
    if (label) {
      expect(screen.getByText(label)).toBeVisible()
      expect(screen.getByRole('button', { name: /Vaccinations/ })).toBeInTheDocument()
    } else {
      expect(screen.getByRole('button')).not.toHaveAccessibleName(/vaccination|booster/i)
      expect(
        screen.queryByText(/Overdue|Due soon|No boosters|No next date/i)
      ).not.toBeInTheDocument()
    }
  })

  it('skips vaccination queries for unsupported species, public cards and read-only viewers', () => {
    renderWithRouter(
      <>
        <PetCardCompact pet={{ ...mockPet, pet_type: { slug: 'rabbit' } }} />
        <PetCardCompact pet={mockPet} showPrivateHealthSummary={false} />
        <PetCardCompact pet={{ ...mockPet, viewer_permissions: { can_edit: false } }} />
      </>
    )
    expect(useVaccinations).not.toHaveBeenCalled()
  })

  it('shows medium photo with thumb preview when photos array is populated', () => {
    const petWithPhotos: Pet = {
      ...mockPet,
      photo_url: 'http://example.com/thumb-only.jpg',
      photos: [
        {
          id: 1,
          url: 'http://example.com/medium.jpg',
          thumb_url: 'http://example.com/thumb.jpg',
          is_primary: true,
        },
      ],
    }

    renderWithRouter(<PetCardCompact pet={petWithPhotos} />)

    const img = screen.getByRole('img', { name: 'Photo of Fluffy' })
    expect(img).toHaveAttribute('src', 'http://example.com/thumb.jpg')
  })
})
