<?php

declare(strict_types=1);

namespace App\Services\Placement;

use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementRequestType;
use App\Enums\PlacementResponseStatus;
use App\Enums\TransferRequestStatus;
use App\Models\PlacementRequest;
use App\Models\TransferRequest;
use App\Models\User;
use App\Services\PetAccessService;
use Illuminate\Database\Eloquent\Builder;

class PlacementViewerRoleService
{
    public function __construct(
        private readonly PetAccessService $petAccess,
    ) {}

    /**
     * Return the viewer's request-specific role.
     *
     * An active response or any transfer participation takes precedence over pet
     * management, so a helper cannot manage their own application after joining a Group.
     * An adoption ends the owner side of every finished listing that predates it: the
     * pet's new owners must not inherit applications written to the rescue. Listings
     * still in progress follow the pet, because someone has to be able to close them.
     *
     * @return 'owner'|'helper'|'public'
     */
    public function determine(?User $user, PlacementRequest $placementRequest): string
    {
        if ($user === null) {
            return 'public';
        }

        $placementRequest->loadMissing([
            'pet',
            'responses.helperProfile',
            'transferRequests',
        ]);

        $myResponses = $placementRequest->responses
            ->filter(fn ($response): bool => $response->helperProfile?->user_id === $user->id);
        $hasActiveResponse = $myResponses
            ->contains(fn ($response): bool => $response->status === PlacementResponseStatus::RESPONDED);

        $isTransferParty = $placementRequest->transferRequests
            ->contains(fn ($transfer): bool => $transfer->from_user_id === $user->id
                || $transfer->to_user_id === $user->id);

        $pet = $placementRequest->pet;
        $isParticipant = $hasActiveResponse || $isTransferParty;
        $managesPet = $pet && ($this->petAccess->isDirectOwner($user, $pet)
            || (! $isParticipant && $this->petAccess->canManagePlacements($user, $pet)));

        if ($managesPet && ! $this->closedBeforeAdoption($placementRequest)) {
            return 'owner';
        }

        return $isParticipant || $myResponses->isNotEmpty() ? 'helper' : 'public';
    }

    private function closedBeforeAdoption(PlacementRequest $placementRequest): bool
    {
        if (in_array($placementRequest->status, [
            PlacementRequestStatus::OPEN,
            PlacementRequestStatus::PENDING_TRANSFER,
            PlacementRequestStatus::ACTIVE,
        ], true)) {
            return false;
        }

        // Deleting the adoption listing must not reopen access to the others.
        $adoptions = PlacementRequest::withTrashed()
            ->where('pet_id', $placementRequest->pet_id)
            ->where('request_type', PlacementRequestType::PERMANENT)
            ->select('id');

        return TransferRequest::query()
            ->where('status', TransferRequestStatus::CONFIRMED)
            ->whereIn('placement_request_id', $adoptions)
            ->where(fn (Builder $query) => $query
                ->where('placement_request_id', $placementRequest->id)
                ->orWhere('confirmed_at', '>=', $placementRequest->created_at))
            ->exists();
    }
}
