<?php

declare(strict_types=1);

namespace App\Http\Controllers\TransferRequest;

use App\Enums\NotificationType;
use App\Enums\TransferRequestStatus;
use App\Http\Controllers\Controller;
use App\Models\Pet;
use App\Models\PlacementRequestResponse;
use App\Models\TransferRequest;
use App\Models\User;
use App\Services\NotificationService;
use App\Services\Placement\PlacementRequestCancellationService;
use App\Traits\ApiResponseTrait;
use App\Traits\HandlesOfflineVersionChecks;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use OpenApi\Attributes as OA;

#[OA\Delete(
    path: '/api/transfer-requests/{id}',
    summary: 'Cancel a transfer request (by the initiator/helper)',
    tags: ['Transfer Requests'],
    security: [['sanctum' => []]],
    parameters: [
        new OA\Parameter(
            name: 'id',
            in: 'path',
            required: true,
            description: 'ID of the transfer request to cancel',
            schema: new OA\Schema(type: 'integer')
        ),
    ],
    responses: [
        new OA\Response(
            response: 200,
            description: 'Transfer request canceled successfully',
            content: new OA\JsonContent(
                type: 'object',
                properties: [
                    new OA\Property(property: 'data', ref: '#/components/schemas/TransferRequest'),
                ]
            )
        ),
        new OA\Response(response: 404, description: 'Transfer request not found'),
        new OA\Response(response: 401, description: 'Unauthenticated'),
        new OA\Response(response: 403, description: 'Forbidden: You are not the initiator of this request.'),
        new OA\Response(response: 409, description: 'Only pending requests can be canceled.'),
    ]
)]
class CancelTransferRequestController extends Controller
{
    use ApiResponseTrait;
    use HandlesOfflineVersionChecks;

    public function __construct(
        protected NotificationService $notificationService,
        private readonly PlacementRequestCancellationService $cancellation,
    ) {}

    public function __invoke(Request $request, TransferRequest $transferRequest): JsonResponse
    {
        $this->authorize('cancel', $transferRequest);
        if ($conflict = $this->rejectUnlessBaseVersionMatches($request, $transferRequest)) {
            return $conflict;
        }

        // Ensure pending before proceeding
        if ($transferRequest->status !== TransferRequestStatus::PENDING) {
            return $this->sendError(__('messages.transfer.only_pending_cancel'), 409);
        }

        $declined = DB::transaction(function () use ($transferRequest): ?Collection {
            $petId = $transferRequest->placementRequest?->pet_id;
            if ($petId !== null) {
                Pet::lockForListingChange($petId);
            }
            $current = TransferRequest::query()->whereKey($transferRequest->id)->lockForUpdate()->first();
            if ($current?->status !== TransferRequestStatus::PENDING) {
                return null;
            }
            $this->authorize('cancel', $current);

            $transferRequest->status = TransferRequestStatus::CANCELED;
            $transferRequest->save();

            // Cancel the associated response (which handles placement request reset and relationship cleanup)
            /** @var PlacementRequestResponse|null $response */
            $response = $transferRequest->placementRequestResponse;

            return $response
                ? $this->cancellation->settleResponse($response, fn (PlacementRequestResponse $current): bool => $current->cancel()) ?? collect()
                : collect();
        });
        if ($declined === null) {
            return $this->sendError(__('messages.transfer.only_pending_cancel'), 409);
        }
        $this->cancellation->notifyAllDeclined($declined, $transferRequest->pet);

        // Notify owner (from_user) that the helper canceled their response
        try {
            $pet = $transferRequest->pet;
            if ($pet) {
                /** @var User|null $owner */
                $owner = User::find($transferRequest->from_user_id);
                if ($owner) {
                    /** @var User|null $helper */
                    $helper = User::find($transferRequest->to_user_id);
                    $helperName = $helper ? $helper->name : 'A helper';
                    $placementRequestId = ($transferRequest->placementRequest ? $transferRequest->placementRequest->id : null)
                        ?? $transferRequest->placementRequestResponse?->placement_request_id;

                    $isOpenAgain = (bool) $transferRequest->placementRequest?->fresh()?->isActive();

                    $this->notificationService->send(
                        $owner,
                        NotificationType::HELPER_RESPONSE_CANCELED->value,
                        [
                            'message' => $helperName.' cancelled the pending transfer for '.$pet->name.'.'.($isOpenAgain ? ' The placement request is open again.' : ''),
                            'link' => $placementRequestId ? '/requests/'.$placementRequestId : '/pets/'.$pet->id,
                            'helper_name' => $helperName,
                            'pet_name' => $pet->name,
                            'pet_id' => $pet->id,
                            'transfer_request_id' => $transferRequest->id,
                            'placement_request_id' => $placementRequestId,
                        ]
                    );
                }
            }
        } catch (\Throwable $e) {
            // Notification failure is non-fatal; log and continue
            Log::debug('Failed to send transfer request cancellation notification', ['error' => $e->getMessage()]);
        }

        return $this->sendSuccess($transferRequest);
    }
}
