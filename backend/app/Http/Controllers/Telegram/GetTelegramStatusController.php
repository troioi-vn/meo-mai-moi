<?php

declare(strict_types=1);

namespace App\Http\Controllers\Telegram;

use App\Http\Controllers\Controller;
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

    public function __invoke(TelegramAccountService $accounts): JsonResponse
    {
        $user = Auth::user();

        return $this->sendSuccess([
            'is_connected' => $accounts->isConnected($user),
            'can_disconnect' => $accounts->canDisconnect($user),
            'can_deliver' => $user->routeNotificationForTelegram() !== null,
        ]);
    }
}
