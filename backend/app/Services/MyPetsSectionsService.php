<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\PetRelationshipType;
use App\Models\Group;
use App\Models\GroupMembership;
use App\Models\GroupPet;
use App\Models\Pet;
use App\Models\PetRelationship;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Collection;

/**
 * @phpstan-type ActiveSectionIds array{owned: list<int>, fostering_active: list<int>, shared: list<int>}
 * @phpstan-type SectionIds array{owned: list<int>, fostering_active: list<int>, shared: list<int>, fostering_past: list<int>, group_past: list<int>}
 * @phpstan-type Sections array{owned: Collection<int, Pet>, fostering_active: Collection<int, Pet>, shared: Collection<int, Pet>, fostering_past: Collection<int, Pet>, group_past: Collection<int, Pet>}
 * @phpstan-type SectionsResponse array{owned: Collection<int, Pet>, fostering_active: Collection<int, Pet>, shared: Collection<int, Pet>, fostering_past: Collection<int, Pet>, group_past: Collection<int, Pet>, context: array{type: 'all'}|array{type: 'group', group_id: int, group_name: string}}
 */
class MyPetsSectionsService
{
    public function __construct(private readonly PetAccessService $access) {}

    /**
     * @return SectionsResponse
     */
    public function sectionsForUser(User $user, ?int $groupId = null): array
    {
        return $groupId === null
            ? $this->sectionsForAllContext($user)
            : $this->sectionsForGroupContext($user, $groupId);
    }

    /**
     * @return SectionsResponse
     */
    private function sectionsForAllContext(User $user): array
    {
        $typesByPet = $this->access->activeRelationshipTypesByPet($user);
        $groupPetIds = $this->activeGroupPetIdsForUser($user);
        $activePetIds = array_values(array_unique([...array_keys($typesByPet), ...$groupPetIds]));
        $sectionIds = $this->activeSections($activePetIds, $typesByPet);

        $pastFosterIds = PetRelationship::query()
            ->where('user_id', $user->id)
            ->where('relationship_type', PetRelationshipType::FOSTER)
            ->whereNotNull('end_at')
            ->pluck('pet_id')
            ->map(static fn ($id): int => (int) $id)
            ->unique()
            ->reject(static fn (int $petId): bool => in_array($petId, $activePetIds, true))
            ->values()
            ->all();

        return [
            ...$this->hydrateSections(
                [...$sectionIds, 'fostering_past' => $pastFosterIds, 'group_past' => []],
                $typesByPet,
                $this->access->groupAccessSourcesByPetIds($user, $groupPetIds),
            ),
            'context' => ['type' => 'all'],
        ];
    }

    /**
     * @return SectionsResponse
     */
    private function sectionsForGroupContext(User $user, int $groupId): array
    {
        $group = Group::query()->findOrFail($groupId);
        $isMember = GroupMembership::query()
            ->where('group_id', $group->id)
            ->where('user_id', $user->id)
            ->active()
            ->exists();

        if (! $isMember) {
            throw new AuthorizationException(__('messages.forbidden'));
        }

        $groupPetIds = GroupPet::query()
            ->where('group_id', $group->id)
            ->active()
            ->pluck('pet_id')
            ->map(static fn ($id): int => (int) $id)
            ->unique()
            ->values()
            ->all();

        // A pet that left and returned belongs in the active list.
        $groupPastIds = GroupPet::query()
            ->where('group_id', $group->id)
            ->whereNotNull('end_at')
            ->whereNotIn('pet_id', $groupPetIds)
            ->pluck('pet_id')
            ->map(static fn ($id): int => (int) $id)
            ->unique()
            ->values()
            ->all();

        $typesByPet = $this->access->activeRelationshipTypesByPet($user, $groupPetIds);
        $sectionIds = $this->activeSections($groupPetIds, $typesByPet);

        return [
            ...$this->hydrateSections(
                [...$sectionIds, 'fostering_past' => [], 'group_past' => $groupPastIds],
                $typesByPet,
                $this->access->groupAccessSourcesByPetIds($user, $groupPetIds),
            ),
            'context' => [
                'type' => 'group',
                'group_id' => $group->id,
                'group_name' => $group->name,
            ],
        ];
    }

    /**
     * @param  list<int>  $petIds
     * @param  array<int, list<PetRelationshipType>>  $typesByPet
     * @return ActiveSectionIds
     */
    private function activeSections(array $petIds, array $typesByPet): array
    {
        $sections = ['owned' => [], 'fostering_active' => [], 'shared' => []];
        foreach ($petIds as $petId) {
            $types = $typesByPet[$petId] ?? [];
            $section = match (true) {
                in_array(PetRelationshipType::OWNER, $types, true) => 'owned',
                in_array(PetRelationshipType::FOSTER, $types, true) => 'fostering_active',
                default => 'shared',
            };
            $sections[$section][] = $petId;
        }

        return $sections;
    }

    /**
     * @param  SectionIds  $sectionIds
     * @param  array<int, list<PetRelationshipType>>  $typesByPet
     * @param  array<int, list<array{type: string, role: string, id: int, name: string}>>  $groupSourcesByPet
     * @return Sections
     */
    private function hydrateSections(array $sectionIds, array $typesByPet, array $groupSourcesByPet): array
    {
        $petIds = array_merge(...array_values($sectionIds));
        /** @var Collection<int, Pet> $pets */
        $pets = $petIds === [] ? collect() : Pet::query()
            ->whereIn('id', $petIds)
            ->with(['petType', 'litter:id,name'])
            ->withCardHealthSummary()
            ->get()
            ->keyBy('id');

        $sections = [
            'owned' => collect(),
            'fostering_active' => collect(),
            'shared' => collect(),
            'fostering_past' => collect(),
            'group_past' => collect(),
        ];

        foreach ($sectionIds as $section => $ids) {
            // Historical sections carry no viewer permissions, even for a current owner.
            $isHistory = $section === 'fostering_past' || $section === 'group_past';

            foreach ($ids as $petId) {
                $pet = $pets->get($petId);
                if ($pet === null) {
                    continue;
                }

                $pet->setAttribute('viewer_permissions', $isHistory
                    ? $this->access->emptyViewerPermissions()
                    : $this->access->viewerPermissionsFromSources(
                        $typesByPet[$petId] ?? [],
                        $groupSourcesByPet[$petId] ?? [],
                    ));
                $pet->append('health_summary');
                $sections[$section]->push($pet);
            }
        }

        return $sections;
    }

    /**
     * @return list<int>
     */
    private function activeGroupPetIdsForUser(User $user): array
    {
        return GroupPet::query()
            ->active()
            ->whereHas('group', function ($groupQuery) use ($user): void {
                $groupQuery->whereNull('deleted_at')
                    ->whereHas('activeMemberships', function ($membershipQuery) use ($user): void {
                        $membershipQuery->where('user_id', $user->id);
                    });
            })
            ->pluck('pet_id')
            ->map(static fn ($id): int => (int) $id)
            ->unique()
            ->values()
            ->all();
    }
}
