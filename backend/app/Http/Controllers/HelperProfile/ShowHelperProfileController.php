<?php

declare(strict_types=1);

namespace App\Http\Controllers\HelperProfile;

use App\Http\Controllers\Controller;
use App\Models\HelperProfile;
use App\Models\User;
use App\Services\PetAccessService;
use App\Services\Placement\ApplicantAccessService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Get(
    path: '/helper-profiles/{id}',
    summary: 'Get a specific helper profile',
    tags: ['Helper Profiles'],
    parameters: [
        new OA\Parameter(
            name: 'id',
            in: 'path',
            required: true,
            description: 'ID of the helper profile',
            schema: new OA\Schema(type: 'integer')
        ),
    ],
    responses: [
        new OA\Response(
            response: 200,
            description: 'The helper profile',
            content: new OA\JsonContent(ref: '#/components/schemas/HelperProfileResponse')
        ),
        new OA\Response(
            response: 404,
            description: 'Helper profile not found'
        ),
    ]
)]
class ShowHelperProfileController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(
        Request $request,
        HelperProfile $helperProfile,
        ApplicantAccessService $applicants,
        PetAccessService $petAccess,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();
        $isOwnProfile = $helperProfile->user_id === $user->id;

        // A rescue sees this helper's applications for its own pets. What the
        // helper wrote to other rescues is not theirs to read.
        $managedRequestIds = $isOwnProfile ? null : $applicants->managedRequestIds($user, $helperProfile);
        if ($managedRequestIds?->isEmpty()) {
            return $this->sendError(__('messages.forbidden'), 403);
        }

        $helperProfile->load([
            'media',
            'user:id,name,email',
            'petTypes',
            'cities',
            'placementResponses' => function ($query) use ($helperProfile, $managedRequestIds): void {
                // Helpers can cancel and re-respond, which creates multiple rows for the same
                // placement_request_id. For profile views, only show the latest response per request.
                $query->whereIn('id', function ($subQuery) use ($helperProfile): void {
                    $subQuery
                        ->selectRaw('MAX(id)')
                        ->from('placement_request_responses')
                        ->where('helper_profile_id', $helperProfile->id)
                        ->groupBy('placement_request_id');
                });
                if ($managedRequestIds !== null) {
                    $query->whereIn('placement_request_id', $managedRequestIds);
                }
                $query->with([
                    'placementRequest.pet.petType',
                    'placementRequest.user:id,name',
                    'placementRequest.transferRequests' => fn ($transfers) => $transfers
                        ->where('to_user_id', $helperProfile->user_id),
                ]);
            },
        ]);

        $helperProfile->user?->setVisible(User::APPLICANT_FIELDS);
        foreach ($helperProfile->placementResponses as $response) {
            $response->placementRequest?->user?->setVisible(User::IDENTITY_FIELDS);

            // Applying to a listing does not reveal where the pet lives.
            $pet = $response->placementRequest?->pet;
            if ($pet !== null && ! $petAccess->canEdit($user, $pet)) {
                $pet->makeHidden('address');
            }
        }

        return $this->sendSuccess($helperProfile);
    }
}
