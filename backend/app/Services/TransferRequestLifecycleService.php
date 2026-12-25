<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\NotificationType;
use App\Enums\PetRelationshipType;
use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementRequestType;
use App\Enums\TransferConfirmationResult;
use App\Enums\TransferRequestStatus;
use App\Models\GroupPet;
use App\Models\Pet;
use App\Models\PlacementRequest;
use App\Models\PlacementRequestResponse;
use App\Models\TransferRequest;
use App\Models\User;
use App\Services\Groups\GroupPetService;
use App\Services\Placement\PlacementRequestCancellationService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class TransferRequestLifecycleService
{
    public function __construct(
        private readonly NotificationService $notificationService,
        private readonly PetRelationshipService $petRelationshipService,
        private readonly GroupPetService $groupPetService,
        private readonly PlacementRequestCancellationService $cancellation,
    ) {}

    public function confirm(TransferRequest $transferRequest, User $actor): bool
    {
        return $this->confirmWithResult($transferRequest, $actor) !== TransferConfirmationResult::FAILED;
    }

    public function confirmWithResult(TransferRequest $transferRequest, User $actor): TransferConfirmationResult
    {
        if ($transferRequest->status === TransferRequestStatus::CONFIRMED) {
            return TransferConfirmationResult::ALREADY_CONFIRMED;
        }

        if ($transferRequest->status !== TransferRequestStatus::PENDING) {
            return TransferConfirmationResult::FAILED;
        }

        $declined = collect();
        $result = DB::transaction(function () use ($transferRequest, $actor, &$declined): TransferConfirmationResult {
            $this->lockPet($transferRequest);
            $locked = TransferRequest::query()
                ->whereKey($transferRequest->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status === TransferRequestStatus::CONFIRMED) {
                return TransferConfirmationResult::ALREADY_CONFIRMED;
            }

            if ($locked->status !== TransferRequestStatus::PENDING) {
                return TransferConfirmationResult::FAILED;
            }

            $locked->update([
                'status' => TransferRequestStatus::CONFIRMED,
                'confirmed_at' => now(),
            ]);

            $placement = $locked->placementRequest;
            if (! $placement instanceof PlacementRequest) {
                return TransferConfirmationResult::CONFIRMED;
            }

            $placement->update([
                'status' => match ($placement->request_type) {
                    PlacementRequestType::PERMANENT => PlacementRequestStatus::FINALIZED,
                    default => PlacementRequestStatus::ACTIVE,
                },
            ]);

            /** @var Pet|null $pet */
            $pet = $placement->pet;
            /** @var User|null $owner */
            $owner = $locked->fromUser;
            /** @var User|null $helper */
            $helper = $locked->toUser;

            $result = TransferConfirmationResult::CONFIRMED;
            if ($pet && $owner && $helper) {
                if ($placement->request_type === PlacementRequestType::PERMANENT) {
                    $this->completePermanentHandover($pet, $owner, $helper, $actor);
                    // The previous owner's other listings no longer have anyone behind them.
                    $declined = $this->cancellation->cancelOpenForPet($pet);
                    $result = TransferConfirmationResult::ADOPTION_COMPLETED;
                } elseif (in_array($placement->request_type, [PlacementRequestType::FOSTER_PAID, PlacementRequestType::FOSTER_FREE], true)) {
                    $this->petRelationshipService->addFoster($pet, $helper, $actor, now());
                }
            }

            if ($locked->placement_request_response_id) {
                $placement->rejectOtherResponses($locked->placement_request_response_id);
            }

            return $result;
        });

        if ($result === TransferConfirmationResult::CONFIRMED || $result === TransferConfirmationResult::ADOPTION_COMPLETED) {
            $this->notifyConfirmed($transferRequest->fresh());
            $this->cancellation->notifyAllDeclined($declined, $transferRequest->placementRequest?->pet);
        }

        return $result;
    }

    /** @param (callable(TransferRequest): mixed)|null $authorize throws when the caller lost access while waiting for the lock */
    public function reject(TransferRequest $transferRequest, ?callable $authorize = null): bool
    {
        if ($transferRequest->status !== TransferRequestStatus::PENDING) {
            return false;
        }

        $declined = collect();
        $transitioned = DB::transaction(function () use ($transferRequest, $authorize, &$declined): bool {
            $this->lockPet($transferRequest);
            $locked = TransferRequest::query()
                ->whereKey($transferRequest->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== TransferRequestStatus::PENDING) {
                return false;
            }
            if ($authorize !== null) {
                $authorize($locked);
            }

            $locked->update([
                'status' => TransferRequestStatus::REJECTED,
                'rejected_at' => now(),
            ]);

            $response = $locked->placementRequestResponse;
            if ($response) {
                $declined = $this->cancellation->settleResponse(
                    $response,
                    fn (PlacementRequestResponse $current): bool => $current->reject(),
                ) ?? collect();
            }

            return true;
        });

        if ($transitioned) {
            $this->notifyRejected($transferRequest->fresh());
            $this->cancellation->notifyAllDeclined($declined, $transferRequest->placementRequest?->pet);
        }

        return $transitioned;
    }

    private function lockPet(TransferRequest $transferRequest): void
    {
        $petId = $transferRequest->placementRequest?->pet_id;
        if ($petId !== null) {
            Pet::lockForListingChange($petId);
        }
    }

    private function completePermanentHandover(
        Pet $pet,
        User $owner,
        User $helper,
        User $actor
    ): void {
        // Read the attachment before transferring: the detach below erases the
        // very state the viewer-grant decision depends on.
        $wasGroupAttached = GroupPet::query()
            ->where('pet_id', $pet->id)
            ->active()
            ->exists();

        // Every owner hands over, not just the one named on the transfer. A rescue
        // pet can be co-owned, and leaving one volunteer holding OWNER after the
        // cat is adopted is invisible until someone edits a stranger's pet.
        $this->petRelationshipService->transferAllOwnership($pet, $helper, $actor);

        if ($wasGroupAttached) {
            // The cat belongs to the adopter now. The group keeps its record of the
            // placement, not standing access to someone else's pet.
            $this->groupPetService->endAllActiveAssignmentsForPet($pet);

            return;
        }

        if (! $this->petRelationshipService->hasActiveRelationship($owner, $pet, PetRelationshipType::OWNER)) {
            $this->petRelationshipService->addViewer($pet, $owner, $actor);
        }
    }

    private function notifyConfirmed(TransferRequest $transferRequest): void
    {
        try {
            $pet = $transferRequest->pet;
            $owner = $transferRequest->fromUser;
            $helper = $transferRequest->toUser;

            if (! $pet || ! $owner) {
                return;
            }

            $placement = $transferRequest->placementRequest;
            $placementRequestId = $placement?->id;
            $isPermanent = $placement?->request_type === PlacementRequestType::PERMANENT;

            $this->notificationService->send(
                $owner,
                NotificationType::TRANSFER_CONFIRMED->value,
                [
                    'message' => $helper->name.' has confirmed receiving '.$pet->name
                        .($isPermanent ? '. The ownership transfer is complete.' : '. The placement is now active.'),
                    'link' => $placementRequestId ? '/requests/'.$placementRequestId : '/pets/'.$pet->id,
                    'pet_name' => $pet->name,
                    'pet_id' => $pet->id,
                    'helper_name' => $helper?->name,
                    'transfer_request_id' => $transferRequest->id,
                    'placement_request_id' => $placementRequestId,
                ],
            );
        } catch (\Throwable $exception) {
            Log::debug('Failed to notify owner on transfer confirmation', [
                'transfer_request_id' => $transferRequest->id,
                'error' => $exception->getMessage(),
            ]);
        }
    }

    private function notifyRejected(TransferRequest $transferRequest): void
    {
        try {
            $pet = $transferRequest->pet;
            $helper = $transferRequest->toUser;

            if (! $pet || ! $helper) {
                return;
            }

            $placementRequestId = $transferRequest->placementRequest->id;

            $this->notificationService->send(
                $helper,
                NotificationType::HELPER_RESPONSE_REJECTED->value,
                [
                    'message' => 'The transfer for '.$pet->name.' was cancelled by the owner.',
                    'link' => $placementRequestId ? '/requests/'.$placementRequestId : '/pets/'.$pet->id.'/view',
                    'pet_name' => $pet->name,
                    'pet_id' => $pet->id,
                    'transfer_request_id' => $transferRequest->id,
                    'placement_request_id' => $placementRequestId,
                ],
            );
        } catch (\Throwable $exception) {
            Log::debug('Failed to send transfer request rejection notification', [
                'error' => $exception->getMessage(),
            ]);
        }
    }
}
