<?php

declare(strict_types=1);

namespace App\Services\Placement;

use App\Models\GroupPet;
use App\Models\HelperProfile;
use App\Models\PlacementRequest;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Decides whose applications a rescue may read. The answer follows the
 * request-specific role, so it ends when someone leaves the group or the pet
 * changes hands, whoever created the listing.
 */
class ApplicantAccessService
{
    public function __construct(
        private readonly PlacementViewerRoleService $viewerRoles,
    ) {}

    public function canViewProfile(?User $viewer, HelperProfile $profile): bool
    {
        if (! $viewer instanceof User) {
            return false;
        }

        return $profile->user_id === $viewer->id
            || $this->managedRequests($viewer, $profile)->isNotEmpty();
    }

    /**
     * Requests this helper applied to that the viewer handles for the rescue.
     *
     * @return Collection<int, int>
     */
    public function managedRequestIds(User $viewer, HelperProfile $profile): Collection
    {
        return $this->managedRequests($viewer, $profile)->pluck('id')->values();
    }

    /**
     * Every helper who applied to a request the viewer handles for the rescue.
     *
     * @return Collection<int, int>
     */
    public function applicantProfileIds(User $viewer): Collection
    {
        return $this->managedRequests($viewer)
            ->flatMap(fn (PlacementRequest $request) => $request->responses->pluck('helper_profile_id'))
            ->unique()
            ->values();
    }

    /** @return Collection<int, PlacementRequest> */
    private function managedRequests(User $viewer, ?HelperProfile $profile = null): Collection
    {
        // Narrow to pets the viewer may manage, then let the role service decide.
        $groupPetIds = GroupPet::query()
            ->active()
            ->whereHas('group.activeMemberships', fn (Builder $query) => $query->where('user_id', $viewer->id))
            ->select('pet_id');

        return PlacementRequest::query()
            ->whereHas('responses', fn (Builder $query) => $profile === null
                ? $query
                : $query->where('helper_profile_id', $profile->id))
            ->where(fn (Builder $query) => $query
                ->whereHas('pet.owners', fn (Builder $owners) => $owners->where('users.id', $viewer->id))
                ->orWhereIn('pet_id', $groupPetIds))
            ->with(['pet', 'responses.helperProfile', 'transferRequests'])
            ->get()
            ->filter(fn (PlacementRequest $request): bool => $this->viewerRoles->determine($viewer, $request) === 'owner')
            ->toBase();
    }
}
