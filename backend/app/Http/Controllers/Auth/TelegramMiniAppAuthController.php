<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\Telegram\TelegramIdentityConflict;
use App\Services\Telegram\TelegramOnboarding;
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
    description: 'Verifies Telegram Mini App initData signature and signs in a known user or starts a session-bound choice.',
    tags: ['Authentication'],
    requestBody: new OA\RequestBody(
        required: true,
        content: new OA\JsonContent(
            required: ['init_data'],
            properties: [
                new OA\Property(property: 'init_data', type: 'string'),
                new OA\Property(property: 'bot_choice', type: 'string'),
                new OA\Property(property: 'redirect_path', type: 'string'),
            ]
        )
    ),
    responses: [
        new OA\Response(response: 409, description: 'Telegram account conflict'),
        new OA\Response(response: 200, description: 'Authenticated or awaiting a choice', content: new OA\JsonContent(properties: [
            new OA\Property(property: 'success', type: 'boolean'),
            new OA\Property(property: 'data', type: 'object', properties: [
                new OA\Property(property: 'onboarding', type: 'string'),
                new OA\Property(property: 'created', type: 'boolean'),
                new OA\Property(property: 'linked_telegram', type: 'boolean'),
                new OA\Property(property: 'user', type: 'object'),
            ]),
        ])),
        new OA\Response(response: 422, description: 'Invalid Telegram auth payload'),
    ]
)]
class TelegramMiniAppAuthController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(
        Request $request,
        TelegramMiniAppAuthService $telegramAuthService,
        TelegramOnboarding $onboarding,
        TelegramUserAuthService $userAuthService
    ): JsonResponse {
        $validated = $request->validate([
            'init_data' => ['required', 'string', 'max:8192'],
            'bot_choice' => ['sometimes', 'alpha_num:ascii', 'size:40'],
            'redirect_path' => ['nullable', 'string', 'max:2048'],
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
            $bot = isset($validated['bot_choice'])
                ? $onboarding->takeBotChoice($validated['bot_choice'], $telegramData['telegram_user_id']) : null;
            if ($bot) {
                $telegramData['auth_date_ms'] = min($telegramData['auth_date_ms'], $bot['data']['auth_date_ms']);
            }
            $user = $userAuthService->authenticate($telegramData, Auth::guard('web')->user());
            if (! $user) {
                $token = $onboarding->start($telegramData, $bot ? $bot['redirect'] : ($validated['redirect_path'] ?? null),
                    $bot['locale'] ?? app()->getLocale(), $bot ? 'existing' : 'choice', fromBot: $bot !== null);
                $request->session()->put('telegram_origin', $token);
                $request->session()->forget('telegram_account');

                return $this->sendSuccess(['onboarding' => $token]);
            }
        } catch (TelegramIdentityConflict $conflict) {
            return $this->sendError(__('messages.telegram.'.$conflict->reason), 409);
        }

        Auth::guard('web')->login($user, true);
        $request->session()->regenerate();

        return $this->sendSuccessWithMeta([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'email_verified_at' => $user->email_verified_at?->toIso8601String(),
            ],
            'created' => false,
            'linked_telegram' => true,
        ], 'Telegram account authenticated.');
    }
}
