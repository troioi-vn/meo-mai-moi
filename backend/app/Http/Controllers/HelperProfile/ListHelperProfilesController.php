<?php

declare(strict_types=1);

namespace App\Http\Controllers\HelperProfile;

use App\Enums\HelperProfileStatus;
use App\Http\Controllers\Controller;
use App\Models\HelperProfile;
use App\Models\User;
use App\Services\Placement\ApplicantAccessService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Get(
    path: '/helper-profiles',
    summary: 'List helper profiles',
    tags: ['Helper Profiles'],
    responses: [
        new OA\Response(
            response: 200,
            description: 'A list of helper profiles',
            content: new OA\JsonContent(ref: '#/components/schemas/HelperProfileArrayResponse')
        ),
    ]
)]
class ListHelperProfilesController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(Request $request, ApplicantAccessService $applicants): JsonResponse
    {
        $user = $request->user();

        // Get helper profiles owned by the user (excluding deleted)
        $ownedProfileIds = HelperProfile::where('user_id', $user->id)
            ->where('status', '!=', HelperProfileStatus::DELETED)
            ->pluck('id');

        // Helpers who applied to a listing this user handles (excluding deleted)
        $respondedProfileIds = HelperProfile::query()
            ->where('status', '!=', HelperProfileStatus::DELETED)
            ->whereIn('id', $applicants->applicantProfileIds($user))
            ->pluck('id');

        // Merge and get unique IDs
        $visibleProfileIds = $ownedProfileIds->merge($respondedProfileIds)->unique();

        $helperProfiles = HelperProfile::with('media', 'user:id,name', 'petTypes', 'cities')
            ->whereIn('id', $visibleProfileIds)
            ->get();
        $helperProfiles->each(fn (HelperProfile $profile) => $profile->user?->setVisible(User::IDENTITY_FIELDS));

        return $this->sendSuccess($helperProfiles);
    }
}
