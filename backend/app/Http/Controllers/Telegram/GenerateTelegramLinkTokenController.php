<?php

declare(strict_types=1);

namespace App\Http\Controllers\Telegram;

use App\Http\Controllers\Controller;
use App\Services\SettingsService;
use App\Services\Telegram\TelegramIdentityService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/telegram/link-token',
    tags: ['Telegram'],
    security: [['sanctum' => []]],
    responses: [
        new OA\Response(
            response: 200,
            description: 'OK',
            content: new OA\JsonContent(
                type: 'object',
                properties: [
                    new OA\Property(
                        property: 'data',
                        required: ['link_url'],
                        type: 'object',
                        properties: [
                            new OA\Property(property: 'link_url', type: 'string'),
                        ]
                    ),
                ]
            )
        ),
    ]
)]
class GenerateTelegramLinkTokenController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(SettingsService $settingsService): JsonResponse
    {
        $user = Auth::user();

        $botUsername = $settingsService->getTelegramBotUsername();
        if ($botUsername === null) {
            return $this->sendError('Telegram bot username is not configured.', 503);
        }

        $token = Str::random(32);
        $issuedAt = now();
        $user->update([
            'telegram_link_token' => $token,
            'telegram_link_token_issued_at_ms' => $issuedAt->getTimestampMs(),
            'telegram_link_token_expires_at' => $issuedAt->copy()->addMinutes(TelegramIdentityService::LINK_MINUTES),
        ]);

        $linkUrl = "https://t.me/{$botUsername}?start={$token}";

        return $this->sendSuccess([
            'link_url' => $linkUrl,
        ]);
    }
}
