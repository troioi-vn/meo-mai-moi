<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\GroupRole;
use App\Enums\PetRelationshipType;
use App\Enums\PetStatus;
use App\Enums\PlacementRequestStatus;
use App\Enums\TransferRequestStatus;
use App\Models\GroupMembership;
use App\Models\GroupPet;
use App\Models\Pet;
use App\Models\PetRelationship;
use App\Models\User;

class PetAccessService
{
    private const VIEWABLE_RELATIONSHIP_TYPES = [
        PetRelationshipType::OWNER,
        PetRelationshipType::EDITOR,
        PetRelationshipType::VIEWER,
        PetRelationshipType::FOSTER,
        PetRelationshipType::SITTER,
    ];

    private const EDITABLE_RELATIONSHIP_TYPES = [
        PetRelationshipType::OWNER,
        PetRelationshipType::EDITOR,
    ];

    /**
     * Whether the user may view the pet (direct relationship, Group membership, public visibility, or pending transfer).
     * Main-app authorization does not use global admin-role shortcuts.
     */
    public function canView(?User $user, Pet $pet): bool
    {
        $isPubliclyViewable = $this->isPubliclyViewable($pet);

        if (! $user) {
            return $isPubliclyViewable;
        }

        if ($this->hasDirectViewAccess($user, $pet)) {
            return true;
        }

        if ($this->hasGroupAccess($user, $pet)) {
            return true;
        }

        if ($this->isPendingTransferRecipient($pet, $user)) {
            return true;
        }

        return $isPubliclyViewable;
    }

    /**
     * Whether the user may edit the pet via direct owner/editor access or active Group membership.
     */
    public function canEdit(User $user, Pet $pet): bool
    {
        if ($this->hasActiveRelationshipType($user, $pet, self::EDITABLE_RELATIONSHIP_TYPES)) {
            return true;
        }

        return $this->hasGroupAccess($user, $pet);
    }

    /**
     * Whether the user may read the pet's health records. Foster carers need them to
     * look after the animal, but changing them still takes edit access.
     */
    public function canViewHealth(User $user, Pet $pet): bool
    {
        return $this->canEdit($user, $pet)
            || $this->hasActiveRelationshipType($user, $pet, [PetRelationshipType::FOSTER]);
    }

    /**
     * Whether the user has an active direct owner relationship.
     */
    public function isDirectOwner(User $user, Pet $pet): bool
    {
        return $this->hasActiveRelationshipType($user, $pet, [PetRelationshipType::OWNER]);
    }

    /**
     * Placement management belongs to direct owners and active members of a Group sharing the pet.
     */
    public function canManagePlacements(User $user, Pet $pet): bool
    {
        return $this->isDirectOwner($user, $pet) || $this->hasGroupAccess($user, $pet);
    }

    /**
     * People management (invite/remove/transfer) requires direct ownership.
     */
    public function canManagePeople(User $user, Pet $pet): bool
    {
        return $this->isDirectOwner($user, $pet);
    }

    /**
     * Delete requires direct ownership. Admin operational delete stays on Filament abilities.
     */
    public function canDelete(User $user, Pet $pet): bool
    {
        return $this->isDirectOwner($user, $pet);
    }

    /**
     * Ownership transfer requires direct ownership.
     */
    public function canTransferOwnership(User $user, Pet $pet): bool
    {
        return $this->isDirectOwner($user, $pet);
    }

    /**
     * @return list<array{type: string, role: string, id?: int, name?: string}>
     */
    public function accessSources(User $user, Pet $pet): array
    {
        return [
            ...$this->accessSourcesFromTypes($this->activeRelationshipTypesFor($user, $pet)),
            ...$this->groupAccessSourcesFor($user, $pet),
        ];
    }

    /**
     * Build viewer_permissions for authenticated private responses.
     *
     * @return array{
     *     can_edit: bool,
     *     can_view_health: bool,
     *     can_delete: bool,
     *     can_manage_people: bool,
     *     can_manage_placements: bool,
     *     can_transfer_ownership: bool,
     *     can_view_contact: bool,
     *     is_owner: bool,
     *     is_editor: bool,
     *     is_viewer: bool,
     *     is_foster: bool,
     *     is_sitter: bool,
     *     access_sources: list<array{type: string, role: string, id?: int, name?: string}>
     * }
     */
    public function viewerPermissions(User $user, Pet $pet): array
    {
        $types = $this->activeRelationshipTypesFor($user, $pet);
        $groupSources = $this->groupAccessSourcesFor($user, $pet);

        return $this->viewerPermissionsFromSources($types, $groupSources);
    }

    /**
     * Public-safe subset of viewer permissions. Never includes access_sources.
     *
     * @return array{
     *     is_owner: bool,
     *     is_viewer: bool,
     *     has_active_relationship: bool
     * }
     */
    public function publicViewerPermissions(?User $user, Pet $pet): array
    {
        if (! $user instanceof User) {
            return [
                'is_owner' => false,
                'is_viewer' => false,
                'has_active_relationship' => false,
            ];
        }

        $types = $this->activeRelationshipTypesFor($user, $pet);
        $typeValues = array_map(static fn (PetRelationshipType $type): string => $type->value, $types);
        $hasGroupAccess = $this->hasGroupAccess($user, $pet);

        return [
            'is_owner' => in_array(PetRelationshipType::OWNER->value, $typeValues, true),
            'is_viewer' => in_array(PetRelationshipType::VIEWER->value, $typeValues, true),
            'has_active_relationship' => $types !== [] || $hasGroupAccess,
        ];
    }

    public function isPubliclyViewable(Pet $pet): bool
    {
        if ($pet->status === PetStatus::LOST) {
            return true;
        }

        return $pet->placementRequests()
            ->where('status', PlacementRequestStatus::OPEN)
            ->exists();
    }

    public function isPendingTransferRecipient(Pet $pet, User $user): bool
    {
        return $pet->placementRequests()
            ->where('status', PlacementRequestStatus::PENDING_TRANSFER)
            ->whereHas('transferRequests', function ($query) use ($user): void {
                $query->where('to_user_id', $user->id)
                    ->where('status', TransferRequestStatus::PENDING);
            })
            ->exists();
    }

    public function hasDirectViewAccess(User $user, Pet $pet): bool
    {
        return $this->hasActiveRelationshipType($user, $pet, self::VIEWABLE_RELATIONSHIP_TYPES);
    }

    public function hasGroupAccess(User $user, Pet $pet): bool
    {
        return GroupPet::query()
            ->where('pet_id', $pet->id)
            ->active()
            ->whereHas('group', function ($groupQuery) use ($user): void {
                $groupQuery->whereNull('deleted_at')
                    ->whereHas('activeMemberships', function ($membershipQuery) use ($user): void {
                        $membershipQuery->where('user_id', $user->id);
                    });
            })
            ->exists();
    }

    /**
     * @param  list<PetRelationshipType>  $types
     * @param  list<array{type: string, role: string, id?: int, name?: string}>  $groupSources
     * @return array{
     *     can_edit: bool,
     *     can_view_health: bool,
     *     can_delete: bool,
     *     can_manage_people: bool,
     *     can_manage_placements: bool,
     *     can_transfer_ownership: bool,
     *     can_view_contact: bool,
     *     is_owner: bool,
     *     is_editor: bool,
     *     is_viewer: bool,
     *     is_foster: bool,
     *     is_sitter: bool,
     *     access_sources: list<array{type: string, role: string, id?: int, name?: string}>
     * }
     */
    public function viewerPermissionsFromSources(array $types, array $groupSources): array
    {
        $typeValues = array_map(static fn (PetRelationshipType $type): string => $type->value, $types);
        $isOwner = in_array(PetRelationshipType::OWNER->value, $typeValues, true);
        $hasDirectEdit = $isOwner || in_array(PetRelationshipType::EDITOR->value, $typeValues, true);
        $canEdit = $hasDirectEdit || $groupSources !== [];

        return [
            'can_edit' => $canEdit,
            'can_view_health' => $canEdit || in_array(PetRelationshipType::FOSTER->value, $typeValues, true),
            'can_delete' => $isOwner,
            'can_manage_people' => $isOwner,
            'can_manage_placements' => $isOwner || $groupSources !== [],
            'can_transfer_ownership' => $isOwner,
            'can_view_contact' => ! $isOwner,
            'is_owner' => $isOwner,
            'is_editor' => in_array(PetRelationshipType::EDITOR->value, $typeValues, true),
            'is_viewer' => in_array(PetRelationshipType::VIEWER->value, $typeValues, true),
            'is_foster' => in_array(PetRelationshipType::FOSTER->value, $typeValues, true),
            'is_sitter' => in_array(PetRelationshipType::SITTER->value, $typeValues, true),
            'access_sources' => [
                ...$this->accessSourcesFromTypes($types),
                ...$groupSources,
            ],
        ];
    }

    /**
     * @return array{
     *     can_edit: bool,
     *     can_view_health: bool,
     *     can_delete: bool,
     *     can_manage_people: bool,
     *     can_manage_placements: bool,
     *     can_transfer_ownership: bool,
     *     can_view_contact: bool,
     *     is_owner: bool,
     *     is_editor: bool,
     *     is_viewer: bool,
     *     is_foster: bool,
     *     is_sitter: bool,
     *     access_sources: list<array{type: string, role: string}>
     * }
     */
    public function emptyViewerPermissions(): array
    {
        return [
            'can_edit' => false,
            'can_view_health' => false,
            'can_delete' => false,
            'can_manage_people' => false,
            'can_manage_placements' => false,
            'can_transfer_ownership' => false,
            'can_view_contact' => false,
            'is_owner' => false,
            'is_editor' => false,
            'is_viewer' => false,
            'is_foster' => false,
            'is_sitter' => false,
            'access_sources' => [],
        ];
    }

    /**
     * @param  list<PetRelationshipType>  $types
     * @return list<array{type: string, role: string}>
     */
    private function accessSourcesFromTypes(array $types): array
    {
        $sources = [];
        foreach ($types as $type) {
            $sources[] = [
                'type' => 'relationship',
                'role' => $type->value,
            ];
        }

        return $sources;
    }

    /**
     * @return list<array{type: string, role: string, id: int, name: string}>
     */
    private function groupAccessSourcesFor(User $user, Pet $pet): array
    {
        $byPet = $this->groupAccessSourcesByPetIds($user, [$pet->id]);

        return $byPet[$pet->id] ?? [];
    }

    /**
     * @param  list<int>  $petIds
     * @return array<int, list<array{type: string, role: string, id: int, name: string}>>
     */
    public function groupAccessSourcesByPetIds(User $user, array $petIds): array
    {
        if ($petIds === []) {
            return [];
        }

        $rows = GroupMembership::query()
            ->select([
                'group_memberships.role',
                'groups.id as group_id',
                'groups.name as group_name',
                'group_pets.pet_id',
            ])
            ->join('groups', 'groups.id', '=', 'group_memberships.group_id')
            ->join('group_pets', 'group_pets.group_id', '=', 'groups.id')
            ->where('group_memberships.user_id', $user->id)
            ->whereNull('group_memberships.end_at')
            ->whereNull('group_pets.end_at')
            ->whereNull('groups.deleted_at')
            ->whereIn('group_pets.pet_id', $petIds)
            ->get();

        /** @var array<int, list<array{type: string, role: string, id: int, name: string}>> $sourcesByPetId */
        $sourcesByPetId = [];

        foreach ($rows as $row) {
            $petId = (int) $row->pet_id;
            $role = $row->role instanceof GroupRole
                ? $row->role
                : GroupRole::tryFrom((string) $row->role);

            if ($role === null) {
                continue;
            }

            $sourcesByPetId[$petId][] = [
                'type' => 'group',
                'id' => (int) $row->group_id,
                'name' => (string) $row->group_name,
                'role' => $role->value,
            ];
        }

        return $sourcesByPetId;
    }

    /**
     * @param  list<int>|null  $petIds
     * @return array<int, list<PetRelationshipType>>
     */
    public function activeRelationshipTypesByPet(User $user, ?array $petIds = null): array
    {
        if ($petIds === []) {
            return [];
        }

        $relationships = PetRelationship::query()
            ->where('user_id', $user->id)
            ->when($petIds !== null, fn ($query) => $query->whereIn('pet_id', $petIds))
            ->whereNull('end_at')
            ->get(['pet_id', 'relationship_type']);

        /** @var array<int, list<PetRelationshipType>> $typesByPetId */
        $typesByPetId = [];
        foreach ($relationships as $relationship) {
            $petId = (int) $relationship->pet_id;
            $type = $relationship->relationship_type;
            if (! $type instanceof PetRelationshipType) {
                continue;
            }
            $typesByPetId[$petId][] = $type;
        }

        return $typesByPetId;
    }

    /**
     * @return list<PetRelationshipType>
     */
    private function activeRelationshipTypesFor(User $user, Pet $pet): array
    {
        if ($pet->relationLoaded('relationships')) {
            return $pet->relationships
                ->filter(
                    static fn (PetRelationship $relationship): bool => (int) $relationship->user_id === (int) $user->id
                        && $relationship->end_at === null
                        && $relationship->relationship_type instanceof PetRelationshipType
                )
                ->map(static fn (PetRelationship $relationship): PetRelationshipType => $relationship->relationship_type)
                ->values()
                ->all();
        }

        return PetRelationship::query()
            ->where('pet_id', $pet->id)
            ->where('user_id', $user->id)
            ->whereNull('end_at')
            ->pluck('relationship_type')
            ->filter(static fn ($type): bool => $type instanceof PetRelationshipType)
            ->values()
            ->all();
    }

    /**
     * @param  list<PetRelationshipType>  $types
     */
    private function hasActiveRelationshipType(User $user, Pet $pet, array $types): bool
    {
        if ($types === []) {
            return false;
        }

        if ($pet->relationLoaded('relationships')) {
            return $pet->relationships->contains(
                static function (PetRelationship $relationship) use ($user, $types): bool {
                    return (int) $relationship->user_id === (int) $user->id
                        && $relationship->end_at === null
                        && $relationship->relationship_type instanceof PetRelationshipType
                        && in_array($relationship->relationship_type, $types, true);
                }
            );
        }

        return PetRelationship::query()
            ->where('pet_id', $pet->id)
            ->where('user_id', $user->id)
            ->whereNull('end_at')
            ->whereIn('relationship_type', $types)
            ->exists();
    }
}
