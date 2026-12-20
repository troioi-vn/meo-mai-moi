<?php

declare(strict_types=1);

namespace App\Http\Controllers\Telegram;

use App\Http\Controllers\Controller;
use App\Services\SettingsService;
use App\Services\TelegramAccountService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use OpenApi\Attributes as OA;

#[OA\Get(
    path: '/api/telegram/status',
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
                        required: ['is_connected', 'can_disconnect', 'can_deliver'],
                        type: 'object',
                        properties: [
                            new OA\Property(property: 'is_connected', type: 'boolean'),
                            new OA\Property(property: 'can_disconnect', type: 'boolean'),
                            new OA\Property(property: 'bot_url', type: 'string', nullable: true),
                            new OA\Property(property: 'can_deliver', type: 'boolean'),
                        ]
                    ),
                ]
            )
        ),
    ]
)]
class GetTelegramStatusController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(TelegramAccountService $accounts, SettingsService $settings): JsonResponse
    {
        $user = Auth::user();
        $bot = $settings->getTelegramBotUsername();

        return $this->sendSuccess([
            'is_connected' => $accounts->isConnected($user),
            'can_disconnect' => $accounts->canDisconnect($user),
            'bot_url' => $user->telegram_user_id && (! $user->telegram_chat_id || $user->hasLegacyTelegramGroupChat()) && $bot
                && filled(config('telegram.user_bot.token')) && filled(config('telegram.user_bot.webhook_secret_token'))
                ? "https://t.me/{$bot}?start=login" : null,
            'can_deliver' => $user->routeNotificationForTelegram() !== null,
        ]);
    }
}
