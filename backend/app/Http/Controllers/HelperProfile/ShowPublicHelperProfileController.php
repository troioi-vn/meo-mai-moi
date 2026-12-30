<?php

declare(strict_types=1);

namespace App\Http\Controllers\HelperProfile;

use App\Http\Controllers\Controller;
use App\Models\HelperProfile;
use App\Models\User;
use App\Services\Translation\ContentTranslationService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use OpenApi\Attributes as OA;

#[OA\Get(
    path: '/helpers/{id}',
    summary: 'Get a public helper profile',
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
            description: 'The public helper profile',
            content: new OA\JsonContent(ref: '#/components/schemas/HelperProfileResponse')
        ),
        new OA\Response(response: 404, description: 'Helper profile not found'),
    ]
)]
class ShowPublicHelperProfileController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(HelperProfile $helperProfile, ContentTranslationService $translationService): JsonResponse
    {
        abort_unless($helperProfile->isPubliclyVisible(), 404);

        $helperProfile->load([
            'media',
            'user:id,name',
            'petTypes',
            'cities',
        ]);
        $helperProfile->makeHidden([...HelperProfile::PRIVATE_CONTACT_FIELDS, 'media']);
        $helperProfile->user?->setVisible(User::IDENTITY_FIELDS);

        $data = $helperProfile->toArray();
        $data['experience_translation'] = $translationService->present(
            model: $helperProfile,
            field: 'experience',
            sourceLocale: $helperProfile->experience_locale,
            text: $helperProfile->experience,
            viewerLocale: app()->getLocale(),
        );

        return $this->sendSuccess($data);
    }
}
