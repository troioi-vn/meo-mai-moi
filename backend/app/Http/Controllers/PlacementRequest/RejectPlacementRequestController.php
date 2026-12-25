<?php

declare(strict_types=1);

namespace App\Http\Controllers\PlacementRequest;

use App\Enums\PlacementRequestStatus;
use App\Http\Controllers\Controller;
use App\Models\Pet;
use App\Models\PlacementRequest;
use App\Services\Placement\PlacementRequestCancellationService;
use App\Traits\ApiResponseTrait;
use App\Traits\HandlesOfflineVersionChecks;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/placement-requests/{id}/reject',
    summary: 'Cancel an open placement request',
    tags: ['Placement Requests'],
    security: [['sanctum' => []]],
    parameters: [
        new OA\Parameter(
            name: 'id',
            in: 'path',
            required: true,
            description: 'ID of the placement request to cancel',
            schema: new OA\Schema(type: 'integer')
        ),
    ],
    responses: [
        new OA\Response(
            response: 200,
            description: 'Placement request cancelled successfully',
            content: new OA\JsonContent(
                type: 'object',
                properties: [
                    new OA\Property(property: 'data', ref: '#/components/schemas/PlacementRequest'),
                ]
            )
        ),
        new OA\Response(
            response: 403,
            description: 'Forbidden - Only the pet owner can cancel the placement request'
        ),
        new OA\Response(
            response: 409,
            description: 'Conflict - Placement request is not open, or its base version is stale'
        ),
    ]
)]
class RejectPlacementRequestController extends Controller
{
    use ApiResponseTrait;
    use HandlesOfflineVersionChecks;

    public function __construct(
        private readonly PlacementRequestCancellationService $cancellation,
    ) {}

    public function __invoke(Request $request, PlacementRequest $placementRequest): JsonResponse
    {
        /** @var Pet $pet */
        $pet = $placementRequest->pet;
        $this->authorize('reject', $placementRequest);
        if ($conflict = $this->rejectUnlessBaseVersionMatches($request, $placementRequest)) {
            return $conflict;
        }

        if ($placementRequest->status !== PlacementRequestStatus::OPEN) {
            return $this->sendError(__('messages.placement.only_open_can_cancel'), 409);
        }

        $cancelled = DB::transaction(function () use ($placementRequest, $pet): bool {
            $declined = $this->cancellation->cancel($placementRequest);
            foreach ($declined ?? [] as $response) {
                $this->cancellation->notifyDeclined($response, $pet);
            }

            return $declined !== null;
        });
        if (! $cancelled) {
            return $this->sendError(__('messages.placement.only_open_can_cancel'), 409);
        }

        return $this->sendSuccess($placementRequest->fresh());
    }
}
