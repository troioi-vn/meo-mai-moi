<?php

declare(strict_types=1);

namespace App\Services\Placement;

use App\Enums\NotificationType;
use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementRequestType;
use App\Enums\PlacementResponseStatus;
use App\Models\Pet;
use App\Models\PlacementRequest;
use App\Models\PlacementRequestResponse;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Closes open listings and declines the offers still waiting on them. Closing
 * and notifying are separate so a caller can notify after its transaction.
 */
class PlacementRequestCancellationService
{
    public function __construct(
        private readonly NotificationService $notificationService,
    ) {}

    /**
     * Call inside a transaction: the lock keeps new offers out until it commits.
     *
     * @return Collection<int, PlacementRequestResponse>|null the offers that were declined, or null when the listing is no longer open
     */
    public function cancel(PlacementRequest $placementRequest): ?Collection
    {
        $isOpen = PlacementRequest::query()
            ->whereKey($placementRequest->id)
            ->lockForUpdate()
            ->first()
            ?->isActive();
        if ($isOpen !== true) {
            return null;
        }

        $outstanding = $placementRequest->responses()
            ->where('status', PlacementResponseStatus::RESPONDED)
            ->with('helperProfile.user')
            ->get();

        $placementRequest->markAsCancelled();

        foreach ($outstanding as $response) {
            $response->update([
                'status' => PlacementResponseStatus::REJECTED,
                'rejected_at' => now(),
            ]);
        }

        return $outstanding->toBase();
    }

    /**
     * Close every open listing for a pet. Lock the pet first, so nobody can publish
     * or reopen a listing behind this. Placements already under way are left
     * alone: a foster or sitter still has to hand the animal back.
     *
     * @return Collection<int, PlacementRequestResponse> the offers that were declined
     */
    public function cancelOpenForPet(Pet $pet): Collection
    {
        return PlacementRequest::query()
            ->where('pet_id', $pet->id)
            ->where('status', PlacementRequestStatus::OPEN)
            ->orderBy('id')
            ->get()
            ->flatMap(fn (PlacementRequest $listing): Collection => $this->cancel($listing) ?? collect())
            ->toBase();
    }

    /**
     * Reject or withdraw a response. That puts a listing with an accepted offer
     * back to open, which must not happen once the pet has been adopted.
     *
     * @param  callable(PlacementRequestResponse): bool  $change
     * @param  (callable(PlacementRequestResponse): mixed)|null  $authorize  throws when the caller lost access while waiting for the lock
     * @return Collection<int, PlacementRequestResponse>|null other offers declined with the listing, or null when nothing changed
     */
    public function settleResponse(PlacementRequestResponse $response, callable $change, ?callable $authorize = null): ?Collection
    {
        return DB::transaction(function () use ($response, $change, $authorize): ?Collection {
            $listing = PlacementRequest::withTrashed()->findOrFail($response->placement_request_id);
            Pet::lockForListingChange($listing->pet_id);
            $listing = PlacementRequest::withTrashed()->lockForUpdate()->findOrFail($listing->id);
            $response->refresh();
            if ($authorize !== null) {
                $authorize(PlacementRequestResponse::query()->findOrFail($response->id));
            }

            // The animal is already in foster care. That ends with a return, which
            // also ends the caregiver's access.
            if ($listing->status === PlacementRequestStatus::ACTIVE
                && $listing->request_type !== PlacementRequestType::PET_SITTING
                && $response->status === PlacementResponseStatus::ACCEPTED) {
                return null;
            }
            $wasOpen = $listing->isActive();

            if (! $change($response)) {
                return null;
            }

            $listing->refresh();

            return ! $wasOpen && $listing->isActive() && $listing->predatesAdoption()
                ? $this->cancel($listing) ?? collect()
                : collect();
        });
    }

    /**
     * Someone who has since adopted the pet needs no word about their own offer.
     *
     * @param  Collection<int, PlacementRequestResponse>  $declined
     */
    public function notifyAllDeclined(Collection $declined, ?Pet $pet): void
    {
        if ($pet === null || $declined->isEmpty()) {
            return;
        }
        $ownerIds = $pet->owners()->pluck('users.id');

        foreach ($declined as $response) {
            if ($ownerIds->contains($response->helperProfile?->user_id)) {
                continue;
            }

            try {
                $this->notifyDeclined($response, $pet);
            } catch (\Throwable $exception) {
                Log::debug('Failed to notify applicant of a closed listing', [
                    'placement_response_id' => $response->id,
                    'error' => $exception->getMessage(),
                ]);
            }
        }
    }

    public function notifyDeclined(PlacementRequestResponse $response, Pet $pet): void
    {
        $helper = $response->helperProfile?->user;
        if (! $helper instanceof User) {
            return;
        }

        $this->notificationService->send(
            $helper,
            NotificationType::HELPER_RESPONSE_REJECTED->value,
            [
                'message' => 'The placement request for '.$pet->name.' was cancelled, so your offer is no longer pending. Thank you for reaching out!',
                'link' => '/requests/'.$response->placement_request_id,
                'pet_name' => $pet->name,
                'pet_id' => $pet->id,
                'placement_request_id' => $response->placement_request_id,
                'placement_response_id' => $response->id,
            ],
        );
    }
}
