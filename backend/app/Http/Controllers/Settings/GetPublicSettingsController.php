<?php

declare(strict_types=1);

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Services\SettingsService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use OpenApi\Attributes as OA;

#[OA\Get(
    path: '/api/settings/public',
    summary: 'Get public settings',
    description: 'Retrieve public settings that can be exposed to frontend, such as whether email verification is required.',
    tags: ['Settings'],
    responses: [
        new OA\Response(
            response: 200,
            description: 'Public settings retrieved successfully',
            content: new OA\JsonContent(
                properties: [
                    new OA\Property(property: 'data', type: 'object', properties: [
                        new OA\Property(property: 'email_verification_required', type: 'boolean', example: true),
                        new OA\Property(property: 'telegram_oidc_enabled', type: 'boolean'),
                        new OA\Property(property: 'telegram_bot_username', type: 'string', nullable: true, example: 'meo_mai_moi_bot'),
                        new OA\Property(property: 'litter_min_members', type: 'integer', example: 2),
                        new OA\Property(property: 'litter_max_members', type: 'integer', example: 12),
                        new OA\Property(property: 'mcp_base_url', type: 'string', nullable: true, example: 'https://mcp.meo-mai-moi.com'),
                    ]),
                ]
            )
        ),
        new OA\Response(
            response: 500,
            description: 'Server error',
            content: new OA\JsonContent(
                properties: [
                    new OA\Property(property: 'message', type: 'string', example: 'Unable to retrieve settings'),
                ]
            )
        ),
    ]
)]
class GetPublicSettingsController extends Controller
{
    use ApiResponseTrait;

    public function __construct(
        private SettingsService $settingsService
    ) {}

    public function __invoke(): JsonResponse
    {
        try {
            $settings = $this->settingsService->getPublicSettings();

            return $this->sendSuccess($settings)
                ->header('Cache-Control', 'no-cache'); // Settings can change at any time via admin toggle
        } catch (\Exception $e) {
            Log::error('Failed to retrieve public settings', [
                'exception' => $e,
            ]);

            return $this->sendError(
                'Unable to retrieve settings.',
                500
            );
        }
    }
}
