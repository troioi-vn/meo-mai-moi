<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\Telegram\TelegramIdentityConflict;
use App\Services\TelegramMiniAppAuthService;
use App\Services\TelegramUserAuthService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/auth/telegram/miniapp',
    summary: 'Authenticate using Telegram Mini App initData',
    description: 'Verifies Telegram Mini App initData signature and authenticates or registers a user.',
    tags: ['Authentication'],
    requestBody: new OA\RequestBody(
        required: true,
        content: new OA\JsonContent(
            required: ['init_data'],
            properties: [
                new OA\Property(property: 'init_data', type: 'string'),
            ]
        )
    ),
    responses: [
        new OA\Response(response: 409, description: 'Telegram account conflict'),
        new OA\Response(response: 200, description: 'Authenticated successfully'),
        new OA\Response(response: 422, description: 'Invalid Telegram auth payload'),
    ]
)]
class TelegramMiniAppAuthController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(
        Request $request,
        TelegramMiniAppAuthService $telegramAuthService,
        TelegramUserAuthService $userAuthService
    ): JsonResponse {
        $validated = $request->validate([
            'init_data' => ['required', 'string', 'max:8192'],
        ]);

        try {
            $telegramData = $telegramAuthService->verify($validated['init_data']);
        } catch (\RuntimeException $e) {
            Log::warning('Telegram miniapp auth: runtime error', ['error' => $e->getMessage()]);

            return $this->sendError($e->getMessage(), 500);
        } catch (\InvalidArgumentException $e) {
            Log::warning('Telegram miniapp auth: validation error', ['error' => $e->getMessage()]);

            return $this->sendError($e->getMessage(), 422);
        }

        try {
            $result = $userAuthService->findOrCreate($telegramData, sessionUser: Auth::guard('web')->user());
        } catch (TelegramIdentityConflict $conflict) {
            return $this->sendError(__('messages.telegram.'.$conflict->reason), 409);
        }

        $user = $result['user'];
        $created = $result['created'];
        Auth::guard('web')->login($user, true);
        $request->session()->regenerate();

        return $this->sendSuccessWithMeta([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'email_verified_at' => $user->email_verified_at?->toIso8601String(),
            ],
            'created' => $created,
            'linked_telegram' => true,
        ], $created ? 'Telegram account registered and authenticated.' : 'Telegram account authenticated.');
    }
}
