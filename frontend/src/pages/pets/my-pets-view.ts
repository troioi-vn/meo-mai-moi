import {
  applyPetFilter,
  applyRelationshipFilter,
  type PetFilterState,
} from '@/hooks/use-pet-filter'
import type { PetSectionsResponse } from '@/offline/projections/pets'
import type { Pet, PetType } from '@/types/pet'

const normalizeSectionPets = (pets: readonly (Pet | null | undefined)[] | undefined): Pet[] =>
  (pets ?? []).filter((pet): pet is Pet => Boolean(pet))

const isHiddenByDefault = (pet: Pet): boolean =>
  pet.status === 'deceased' || pet.status === 'archived'

interface MyPetsViewOptions {
  data: PetSectionsResponse | undefined
  filter: PetFilterState
  showAll: boolean
  hasActiveFilters: boolean
}

export function deriveMyPetsView({ data, filter, showAll, hasActiveFilters }: MyPetsViewOptions) {
  const owned = normalizeSectionPets(data?.owned)
  const activeFosters = normalizeSectionPets(data?.fostering_active)
  const shared = normalizeSectionPets(data?.shared)
  const pastFosters = normalizeSectionPets(data?.fostering_past)
  const groupHistory = normalizeSectionPets(data?.group_past)

  const activePets = [...owned, ...activeFosters, ...shared]
  const allPets = [...activePets, ...pastFosters, ...groupHistory]
  const petTypesById = new Map<number, PetType>()

  for (const pet of allPets) {
    if (pet.pet_type && typeof pet.pet_type_id === 'number') {
      petTypesById.set(pet.pet_type_id, pet.pet_type)
    }
  }

  const filterSection = (pets: Pet[], section: 'owned' | 'fostering' | 'shared') =>
    applyPetFilter(applyRelationshipFilter(pets, filter, section), filter)

  const visibleSections = {
    owned: filterSection(showAll ? owned : owned.filter((pet) => !isHiddenByDefault(pet)), 'owned'),
    fostering_active: filterSection(activeFosters, 'fostering'),
    shared: filterSection(shared, 'shared'),
    fostering_past: filterSection(pastFosters, 'fostering'),
    // Keep the group's rehoming record visible while filtering the care lists.
    group_past: groupHistory,
  }

  return {
    visibleSections,
    totalPetCount: allPets.length,
    activePetCount: activePets.filter((pet) => !isHiddenByDefault(pet)).length,
    uniquePetTypes: [...petTypesById.values()].sort((a, b) => a.display_order - b.display_order),
    hasHiddenOwned: owned.some(isHiddenByDefault),
    allFilteredOut:
      allPets.length > 0 &&
      hasActiveFilters &&
      Object.values(visibleSections).every((pets) => pets.length === 0),
  }
}
