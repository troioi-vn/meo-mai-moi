import { renderWithRouter, screen, testQueryClient, waitFor } from '@/testing'
import userEvent from '@testing-library/user-event'
import PetProfilePage from './PetProfilePage'
import { vi, describe, it, expect, beforeEach } from 'vite-plus/test'
import {
  getGetPetsPetMedicalRecordsQueryKey,
  getGetPetsPetVaccinationsQueryKey,
  getGetPetsPetWeightsQueryKey,
} from '@/api/generated/pets/pets'
import { mockPet } from '@/testing/mocks/data/pets'
import { server } from '@/testing/mocks/server'
import { HttpResponse, http } from 'msw'
import { enqueueOperation, removeOperation, updateOperation } from '@/offline/operations'
import type { Pet, PetType, PlacementRequest } from '@/types/pet'

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return {
    ...actual,
    useParams: () => ({ id: '1' }),
  }
})

const createPlacementRequest = (id: number): PlacementRequest => ({
  id,
  pet_id: 1,
  request_type: 'permanent',
  status: 'open',
  created_at: '2026-01-01T00:00:00.000Z',
})

const createDogPetType = (): PetType => ({
  id: mockPet.pet_type?.id ?? 1,
  name: mockPet.pet_type?.name ?? 'Dog',
  slug: 'dog',
  description: mockPet.pet_type?.description ?? '',
  is_active: mockPet.pet_type?.is_active ?? true,
  is_system: mockPet.pet_type?.is_system ?? true,
  display_order: mockPet.pet_type?.display_order ?? 1,
  placement_requests_allowed: true,
  weight_tracking_allowed: false,
  microchips_allowed: false,
  created_at: mockPet.pet_type?.created_at,
  updated_at: mockPet.pet_type?.updated_at,
})

let mockPetData: Pet = {
  ...mockPet,
  pet_type: createDogPetType(),
  viewer_permissions: { can_edit: true, is_owner: true },
  placement_requests: [],
  status: 'active',
}
let mockIsLoading = false
let mockIsFetching = false

vi.mock('@/api/generated/pets/pets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/generated/pets/pets')>()
  return {
    ...actual,
    useGetPetsId: () => ({
      data: mockPetData,
      isLoading: mockIsLoading,
      isFetching: mockIsFetching,
      isError: false,
      error: null,
    }),
    getGetPetsIdQueryKey: (id: number) => [`/pets/${id}`],
    usePutPetsIdStatus: () => ({ mutateAsync: vi.fn() }),
    useDeletePetsId: () => ({ mutateAsync: vi.fn() }),
    usePostPets: () => ({ mutateAsync: vi.fn() }),
    usePutPetsId: () => ({ mutateAsync: vi.fn() }),
    useGetPetTypes: () => ({ data: [], isLoading: false }),
    getGetMyPetsSectionsQueryKey: () => ['/my/pets/sections'],
  }
})

vi.mock('@/components/pet-health/weights/WeightHistoryCard', () => ({
  WeightHistoryCard: () => <div data-testid="weight-history-card" />,
}))

vi.mock('@/components/pet-health/vaccinations/UpcomingVaccinationsSection', () => ({
  UpcomingVaccinationsSection: () => <div data-testid="vaccinations-section" />,
}))

vi.mock('@/components/pet-health/medical/MedicalRecordsSection', () => ({
  MedicalRecordsSection: () => <div data-testid="medical-records-section" />,
}))

vi.mock('@/components/finance/PetFinanceSection', () => ({
  PetFinanceSection: () => <div data-testid="pet-finance-section" />,
}))

vi.mock('@/components/pet-health/vaccinations/VaccinationStatusBadge', () => ({
  VaccinationStatusBadge: () => <div data-testid="vaccination-status-badge" />,
}))

describe('PetProfilePage placement requests list', () => {
  beforeEach(() => {
    mockPetData = {
      ...mockPet,
      pet_type: createDogPetType(),
      viewer_permissions: { can_edit: true, is_owner: true },
      placement_requests: [],
      status: 'active',
    }
  })

  it('shows empty state when there are no placement requests', () => {
    renderWithRouter(<PetProfilePage />, {
      initialEntries: ['/pets/1?tab=placement'],
    })

    expect(screen.getByText('Placement requests')).toBeInTheDocument()
    expect(screen.getByText('No placement requests yet.')).toBeInTheDocument()
  })

  it('renders a clickable list item for each placement request', () => {
    mockPetData.placement_requests = [createPlacementRequest(123)]

    renderWithRouter(<PetProfilePage />, {
      initialEntries: ['/pets/1?tab=placement'],
      routes: [{ path: '/requests/:id', element: <div>Request Detail</div> }],
    })

    const link = screen.getByRole('link', { name: /open placement request 123/i })
    expect(link).toHaveAttribute('href', '/requests/123')
  })
})

describe('PetProfilePage redirect logic', () => {
  beforeEach(() => {
    mockIsLoading = false
    mockIsFetching = false
    // Reset to default owner state
    mockPetData = {
      ...mockPet,
      pet_type: createDogPetType(),
      viewer_permissions: { can_edit: true, is_owner: true },
      placement_requests: [],
      status: 'active',
    }
  })

  it('redirects to public view if user is a viewer', async () => {
    mockPetData.viewer_permissions = {
      can_edit: false,
      is_owner: false,
      is_viewer: true,
    }

    renderWithRouter(<PetProfilePage />, {
      initialEntries: ['/pets/1'],
      routes: [
        { path: '/pets/:id/view', element: <div data-testid="public-view">Public View Page</div> },
      ],
    })

    await waitFor(() => {
      expect(screen.getByTestId('public-view')).toBeInTheDocument()
    })
    expect(screen.queryByText('Access restricted')).not.toBeInTheDocument()
  })

  it.each([
    ['foster', 'is_foster'],
    ['sitter', 'is_sitter'],
  ] as const)('keeps the private profile available to an active %s', async (_label, role) => {
    mockPetData.name = 'Care Access Pet'
    mockPetData.viewer_permissions = {
      can_edit: false,
      is_owner: false,
      is_viewer: false,
      [role]: true,
    }
    mockPetData.placement_requests = [createPlacementRequest(1)]

    renderWithRouter(<PetProfilePage />, {
      initialEntries: ['/pets/1'],
      routes: [
        { path: '/pets/:id/view', element: <div data-testid="public-view">Public View Page</div> },
      ],
    })

    expect(
      await screen.findByRole('heading', { name: 'Care Access Pet', level: 1 })
    ).toBeInTheDocument()
    expect(screen.queryByTestId('public-view')).not.toBeInTheDocument()
    expect(screen.queryByTestId('vaccinations-section')).not.toBeInTheDocument()
    expect(screen.queryByText('Access restricted')).not.toBeInTheDocument()
  })

  it('redirects to public view if pet has active placement request and user is not owner', async () => {
    mockPetData.viewer_permissions = {
      can_edit: false,
      is_owner: false,
      is_viewer: false,
    }
    mockPetData.placement_requests = [createPlacementRequest(1)]

    renderWithRouter(<PetProfilePage />, {
      initialEntries: ['/pets/1'],
      routes: [
        { path: '/pets/:id/view', element: <div data-testid="public-view">Public View Page</div> },
      ],
    })

    await waitFor(() => {
      expect(screen.getByTestId('public-view')).toBeInTheDocument()
    })
  })

  it('does NOT redirect if user is owner even with active placement request', async () => {
    mockPetData.name = 'Owner Pet'
    mockPetData.viewer_permissions = {
      can_edit: true,
      is_owner: true,
      is_viewer: false,
    }
    mockPetData.placement_requests = [createPlacementRequest(1)]

    renderWithRouter(<PetProfilePage />, {
      initialEntries: ['/pets/1'],
      routes: [
        { path: '/pets/:id/view', element: <div data-testid="public-view">Public View Page</div> },
      ],
    })

    // Should show the pet name, not redirect
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Owner Pet', level: 1 })).toBeInTheDocument()
    })
    expect(screen.queryByTestId('public-view')).not.toBeInTheDocument()
  })

  it('explains Group-derived access', async () => {
    mockPetData.name = 'Group Pet'
    mockPetData.viewer_permissions = {
      can_edit: true,
      is_owner: false,
      access_sources: [{ type: 'group', id: 12, name: 'Catarchy Rescue', role: 'member' }],
    }

    renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1?tab=people'] })

    expect(await screen.findByTestId('group-access-sources')).toHaveTextContent('Catarchy Rescue')
    expect(screen.getByTestId('group-access-sources')).toHaveTextContent('Member')
  })
})

describe('PetProfilePage edit query param', () => {
  beforeEach(() => {
    mockPetData = {
      ...mockPet,
      pet_type: createDogPetType(),
      viewer_permissions: { can_edit: true, is_owner: true },
      placement_requests: [],
      status: 'active',
    }
  })

  it('opens inline pet editor on General tab when edit=general is present', async () => {
    renderWithRouter(<PetProfilePage />, {
      initialEntries: ['/pets/1?edit=general'],
    })

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'General' })).toHaveAttribute('data-state', 'active')
    })
    expect(screen.getByRole('button', { name: 'Update pet' })).toBeInTheDocument()
  })
})

describe('PetProfilePage access loading', () => {
  beforeEach(() => {
    mockIsLoading = false
    mockIsFetching = true
    mockPetData = {
      ...mockPet,
      pet_type: createDogPetType(),
      viewer_permissions: undefined,
      placement_requests: [],
      status: 'active',
    }
  })

  it('shows loading instead of access restricted while permissions are refetching', async () => {
    renderWithRouter(<PetProfilePage />, {
      initialEntries: ['/pets/1'],
    })

    expect(screen.getByText('Loading pet information...')).toBeInTheDocument()
    expect(screen.queryByText('Access restricted')).not.toBeInTheDocument()
  })
})

describe('PetProfilePage section tabs', () => {
  beforeEach(() => {
    mockPetData = {
      ...mockPet,
      pet_type: createDogPetType(),
      viewer_permissions: { can_edit: true, is_owner: true },
      placement_requests: [],
      status: 'active',
    }
  })

  it('shows sections as tabs and switches between them', async () => {
    const user = userEvent.setup()
    renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1'] })

    const financesTab = await screen.findByRole('tab', { name: 'Finances' })
    expect(screen.getByRole('tab', { name: 'Health' })).toHaveAttribute('data-state', 'active')
    expect(screen.getByTestId('vaccinations-section')).toBeVisible()
    expect(screen.queryByTestId('medical-records-section')).toBeNull()
    await user.click(financesTab)
    expect(financesTab).toHaveAttribute('data-state', 'active')

    await user.click(screen.getByRole('tab', { name: 'Placement' }))
    expect(screen.getByRole('tab', { name: 'Placement' })).toHaveAttribute('data-state', 'active')
    expect(financesTab).toHaveAttribute('data-state', 'inactive')
  })

  it('opens Health and focuses the weight section from the summary tile', async () => {
    mockPetData.pet_type = { ...createDogPetType(), weight_tracking_allowed: true }
    const user = userEvent.setup()
    renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1?tab=placement'] })

    await user.click(await screen.findByRole('button', { name: /latest weight/i }))

    expect(screen.getByRole('tab', { name: 'Health' })).toHaveAttribute('data-state', 'active')
    await waitFor(() => {
      expect(screen.getByTestId('weight-history-card').parentElement).toHaveFocus()
    })
    expect(await screen.findByRole('button', { name: /next vaccination/i })).toBeVisible()
    expect(screen.queryByRole('button', { name: /last vet visit/i })).toBeNull()
  })

  it('hides private health tiles for a sitter who can view the pet', async () => {
    mockPetData.pet_type = { ...createDogPetType(), slug: 'cat', weight_tracking_allowed: true }
    mockPetData.viewer_permissions = { can_edit: false, is_sitter: true }
    renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1?tab=placement'] })

    expect(await screen.findByRole('heading', { level: 1, name: mockPetData.name })).toBeVisible()
    expect(
      screen.queryByRole('button', { name: /latest weight|next vaccination|last vet visit/i })
    ).toBeNull()
  })

  it('gives a foster carer the health tab without edit access', async () => {
    mockPetData.pet_type = { ...createDogPetType(), slug: 'cat', weight_tracking_allowed: true }
    mockPetData.viewer_permissions = { can_edit: false, can_view_health: true, is_foster: true }
    renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1'] })

    expect(await screen.findByRole('tab', { name: 'Health' })).toBeVisible()
    expect(screen.getByTestId('vaccinations-section')).toBeVisible()
    expect(screen.getByTestId('weight-history-card')).toBeVisible()
    expect(screen.queryByRole('button', { name: /edit/i })).toBeNull()
  })

  it('leaves out the health tab when the viewer may not read health records', async () => {
    mockPetData.pet_type = { ...createDogPetType(), slug: 'cat', weight_tracking_allowed: true }
    mockPetData.viewer_permissions = { can_edit: false, can_view_health: false, is_sitter: true }
    renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1'] })

    expect(await screen.findByRole('tab', { name: 'Finances' })).toBeVisible()
    expect(screen.queryByRole('tab', { name: 'Health' })).toBeNull()
    expect(screen.queryByTestId('weight-history-card')).toBeNull()
  })

  it('withholds the vaccination card when the species ID has no matching cached type', async () => {
    mockPetData.pet_type_id = 999
    renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1'] })
    expect(await screen.findByRole('heading', { level: 1, name: mockPetData.name })).toBeVisible()
    expect(screen.queryByTestId('vaccinations-section')).toBeNull()
    expect(screen.queryByRole('button', { name: /next vaccination/i })).toBeNull()
  })

  it('uses the server overdue flag for the vaccination tile', async () => {
    mockPetData.pet_type = { ...createDogPetType(), slug: 'cat' }
    const dueDate = new Date()
    dueDate.setUTCDate(dueDate.getUTCDate() - 2)
    testQueryClient.setQueryData(getGetPetsPetVaccinationsQueryKey(1, { page: 1, status: 'all' }), {
      data: [
        {
          id: 1,
          vaccine_name: 'Overdue booster',
          due_at: dueDate.toISOString().slice(0, 10),
          is_overdue: true,
        },
        {
          id: 2,
          vaccine_name: 'Rabies',
          due_at: dueDate.toISOString().slice(0, 10),
          is_overdue: false,
        },
      ],
    })
    testQueryClient.setQueryData(getGetPetsPetMedicalRecordsQueryKey(1, { page: 1 }), { data: [] })
    renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1?tab=placement'] })

    const tile = await screen.findByRole('button', { name: /next vaccination/i })
    expect(tile).toHaveTextContent('Rabies')
  })

  it('names an overdue vaccine next to the upcoming one', async () => {
    mockPetData.pet_type = { ...createDogPetType(), slug: 'cat' }
    const day = (offset: number) => {
      const date = new Date()
      date.setUTCDate(date.getUTCDate() + offset)
      return date.toISOString().slice(0, 10)
    }
    testQueryClient.setQueryData(getGetPetsPetVaccinationsQueryKey(1, { page: 1, status: 'all' }), {
      data: [
        { id: 1, vaccine_name: 'FVRCP', due_at: day(-20), is_overdue: true },
        { id: 2, vaccine_name: 'Rabies', due_at: day(30), is_overdue: false },
      ],
    })
    testQueryClient.setQueryData(getGetPetsPetMedicalRecordsQueryKey(1, { page: 1 }), { data: [] })
    renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1?tab=placement'] })

    const tile = await screen.findByRole('button', { name: /next vaccination/i })
    expect(tile).toHaveTextContent('Rabies')
    expect(tile).toHaveTextContent('Overdue: FVRCP')
  })

  it.each([
    { operation: 'create', expected: 'Rabies' },
    { operation: 'update', expected: 'Pending' },
  ] as const)(
    'shows $expected while a vaccination $operation is pending',
    async ({ operation, expected }) => {
      mockPetData.pet_type = { ...createDogPetType(), slug: 'cat' }
      const lastWeek = new Date()
      lastWeek.setUTCDate(lastWeek.getUTCDate() - 7)
      const nextWeek = new Date()
      nextWeek.setUTCDate(nextWeek.getUTCDate() + 7)
      const past = lastWeek.toISOString().slice(0, 10)
      const future = nextWeek.toISOString().slice(0, 10)
      const saved = { id: 1, vaccine_name: 'Rabies', due_at: future, is_overdue: false }
      const operationId = await enqueueOperation({
        idempotencyKey: `vaccination-date-${operation}`,
        entityType: 'vaccination',
        entityId: 1,
        operation,
        payload:
          operation === 'create'
            ? {
                petId: 1,
                vaccine_name: 'Backdated vaccination',
                administered_at: past,
                due_at: past,
              }
            : { petId: 1, recordId: 1, due_at: future },
      })
      try {
        testQueryClient.setQueryData(
          getGetPetsPetVaccinationsQueryKey(1, { page: 1, status: 'all' }),
          { data: [operation === 'create' ? saved : { ...saved, due_at: past, is_overdue: true }] }
        )
        testQueryClient.setQueryData(getGetPetsPetMedicalRecordsQueryKey(1, { page: 1 }), {
          data: [],
        })
        renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1?tab=placement'] })
        expect(await screen.findByRole('button', { name: /next vaccination/i })).toHaveTextContent(
          expected
        )
      } finally {
        await removeOperation(operationId)
      }
    }
  )

  it.each(['failed', 'conflicted'] as const)(
    'links a %s offline change to its vaccination date to the sync center',
    async (status) => {
      mockPetData.pet_type = { ...createDogPetType(), slug: 'cat' }
      const nextWeek = new Date()
      nextWeek.setUTCDate(nextWeek.getUTCDate() + 7)
      const operationId = await enqueueOperation({
        idempotencyKey: `vaccination-date-${status}`,
        entityType: 'vaccination',
        entityId: 1,
        operation: 'create',
        payload: {
          petId: 1,
          vaccine_name: 'Offline vaccination',
          administered_at: new Date().toISOString().slice(0, 10),
          due_at: nextWeek.toISOString().slice(0, 10),
        },
      })
      try {
        await updateOperation(operationId, { status })
        testQueryClient.setQueryData(
          getGetPetsPetVaccinationsQueryKey(1, { page: 1, status: 'all' }),
          { data: [] }
        )
        testQueryClient.setQueryData(getGetPetsPetMedicalRecordsQueryKey(1, { page: 1 }), {
          data: [],
        })
        const { user } = renderWithRouter(<PetProfilePage />, {
          initialEntries: ['/pets/1?tab=placement'],
          routes: [{ path: '/settings/sync', element: <h1>Sync center</h1> }],
        })
        const tile = screen.getByRole('button', { name: /next vaccination/i })
        expect(tile).toHaveTextContent('Sync issues')
        await user.click(tile)
        expect(await screen.findByRole('heading', { name: 'Sync center' })).toBeVisible()
      } finally {
        await removeOperation(operationId)
      }
    }
  )

  it('finds a later-page vet visit when a backdated visit is queued offline', async () => {
    mockPetData.pet_type = { ...createDogPetType(), slug: 'cat' }
    const recentDate = new Date()
    const olderDate = new Date(recentDate)
    olderDate.setUTCDate(olderDate.getUTCDate() - 7)
    const operationId = await enqueueOperation({
      idempotencyKey: 'backdated-vet-visit',
      entityType: 'medical_record',
      entityId: 1,
      operation: 'create',
      payload: {
        petId: 1,
        record_type: 'Vet Visit',
        description: 'Backdated offline visit',
        record_date: olderDate.toISOString().slice(0, 10),
        vet_name: 'Earlier vet',
      },
    })
    testQueryClient.setQueryData(getGetPetsPetMedicalRecordsQueryKey(1, { page: 1 }), {
      data: [
        { id: 1, record_type: 'Medication', record_date: recentDate.toISOString().slice(0, 10) },
      ],
      links: { next: '?page=2' },
    })
    testQueryClient.setQueryData(
      getGetPetsPetMedicalRecordsQueryKey(1, { page: 1, record_type: 'Vet Visit' }),
      {
        data: [
          {
            id: 2,
            record_type: 'Vet Visit',
            vet_name: 'Recent vet',
            record_date: recentDate.toISOString().slice(0, 10),
          },
        ],
      }
    )
    testQueryClient.setQueryData(
      getGetPetsPetMedicalRecordsQueryKey(1, { page: 1, record_type: 'vet_visit' }),
      { data: [] }
    )
    testQueryClient.setQueryData(getGetPetsPetVaccinationsQueryKey(1, { page: 1, status: 'all' }), {
      data: [],
    })

    try {
      renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1?tab=placement'] })
      expect(await screen.findByRole('button', { name: /last vet visit/i })).toHaveTextContent(
        'Recent vet'
      )
    } finally {
      await removeOperation(operationId)
    }
  })

  it.each([
    { field: 'vet name', dateChanged: false },
    { field: 'date', dateChanged: true },
  ])(
    'keeps the cached visit visible after changing its $field offline',
    async ({ dateChanged }) => {
      mockPetData.pet_type = { ...createDogPetType(), slug: 'cat' }
      const recentDate = new Date()
      const olderDate = new Date(recentDate)
      olderDate.setUTCDate(olderDate.getUTCDate() - 7)
      const recordDate = recentDate.toISOString().slice(0, 10)
      const visit = {
        id: 1,
        record_type: 'Vet Visit',
        vet_name: 'Previous vet name',
        record_date: recordDate,
      }
      const lookUpVisits = vi.fn(() => HttpResponse.error())
      server.use(http.get('http://localhost:3000/api/pets/1/medical-records', lookUpVisits))

      const operationId = await enqueueOperation({
        idempotencyKey: 'update-cached-vet-visit',
        entityType: 'medical_record',
        entityId: visit.id,
        operation: 'update',
        payload: {
          petId: 1,
          recordId: visit.id,
          record_type: visit.record_type,
          record_date: dateChanged ? olderDate.toISOString().slice(0, 10) : recordDate,
          vet_name: 'Updated vet name',
        },
      })
      try {
        testQueryClient.setQueryData(getGetPetsPetMedicalRecordsQueryKey(1, { page: 1 }), {
          data: [visit],
          links: { next: '?page=2' },
        })
        testQueryClient.setQueryData(
          getGetPetsPetVaccinationsQueryKey(1, { page: 1, status: 'all' }),
          { data: [] }
        )
        renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1?tab=placement'] })
        const title = dateChanged ? /last known vet visit/i : /last vet visit/i
        expect(screen.getByRole('button', { name: title })).toHaveTextContent('Updated vet name')
        if (dateChanged) {
          await waitFor(() => {
            expect(lookUpVisits).toHaveBeenCalledTimes(2)
          })
          expect(screen.getByRole('button', { name: title })).toHaveTextContent('Updated vet name')
        } else {
          expect(lookUpVisits).not.toHaveBeenCalled()
        }
      } finally {
        await removeOperation(operationId)
      }
    }
  )

  it.each([
    { description: 'with records', hasHistory: true },
    { description: 'with no records', hasHistory: false },
  ])('shows only health history for a deceased pet $description', ({ hasHistory }) => {
    mockPetData.pet_type = { ...createDogPetType(), slug: 'cat', weight_tracking_allowed: true }
    mockPetData.status = 'deceased'
    const recordDate = new Date().toISOString().slice(0, 10)
    const dueDate = new Date()
    dueDate.setUTCDate(dueDate.getUTCDate() + 7)
    testQueryClient.setQueryData(getGetPetsPetWeightsQueryKey(1, { page: 1 }), {
      data: hasHistory ? [{ id: 1, weight_kg: 4.25, record_date: recordDate }] : [],
    })
    testQueryClient.setQueryData(getGetPetsPetMedicalRecordsQueryKey(1, { page: 1 }), {
      data: hasHistory
        ? [{ id: 1, record_type: 'Vet Visit', vet_name: 'Dr. Linh', record_date: recordDate }]
        : [],
    })
    testQueryClient.setQueryData(getGetPetsPetVaccinationsQueryKey(1, { page: 1, status: 'all' }), {
      data: hasHistory
        ? [
            {
              id: 1,
              vaccine_name: 'Rabies',
              due_at: dueDate.toISOString().slice(0, 10),
              is_overdue: false,
            },
          ]
        : [],
    })
    renderWithRouter(<PetProfilePage />, { initialEntries: ['/pets/1?tab=placement'] })

    expect(screen.getByRole('heading', { level: 1, name: mockPetData.name })).toBeVisible()
    expect(
      screen.queryByRole('button', {
        name: /next vaccination|no weight recorded|no visits recorded/i,
      })
    ).toBeNull()
    expect(screen.queryByTestId('vaccination-status-badge')).toBeNull()
    if (hasHistory) {
      expect(screen.getByRole('button', { name: /latest weight/i })).toHaveTextContent('4.25 kg')
      expect(screen.getByRole('button', { name: /last vet visit.*Dr\. Linh/i })).toBeVisible()
    } else {
      expect(screen.queryByRole('button', { name: /latest weight|last vet visit/i })).toBeNull()
    }
  })
})
