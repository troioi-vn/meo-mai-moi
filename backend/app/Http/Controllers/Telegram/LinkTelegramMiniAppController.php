<?php

declare(strict_types=1);

namespace App\Http\Controllers\Telegram;

use App\Http\Controllers\Controller;
use App\Services\Telegram\TelegramIdentityConflict;
use App\Services\Telegram\TelegramIdentityService;
use App\Services\TelegramMiniAppAuthService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/telegram/link-miniapp',
    tags: ['Telegram'],
    security: [['sanctum' => []]],
    requestBody: new OA\RequestBody(required: true, content: new OA\JsonContent(
        required: ['init_data'], properties: [new OA\Property(property: 'init_data', type: 'string')]
    )),
    responses: [
        new OA\Response(
            response: 200,
            description: 'Telegram linked',
            content: new OA\JsonContent(ref: '#/components/schemas/TelegramMiniAppLinkResponse')
        ),
        new OA\Response(response: 409, description: 'Telegram account conflict'),
        new OA\Response(response: 422, description: 'Invalid Telegram auth payload'),
    ]
)]
class LinkTelegramMiniAppController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(Request $request, TelegramMiniAppAuthService $telegramAuthService, TelegramIdentityService $identity): JsonResponse
    {
        try {
            $telegramData = $telegramAuthService->verify($this->validatedInitData($request), 'link');
        } catch (\RuntimeException $e) {
            return $this->sendError($e->getMessage(), 500);
        } catch (\InvalidArgumentException $e) {
            return $this->sendError($e->getMessage(), 422);
        }

        try {
            $user = $identity->link(Auth::user(), $telegramData);
        } catch (TelegramIdentityConflict $conflict) {
            return $this->sendError(__('messages.telegram.'.$conflict->reason), 409);
        }

        return $this->sendSuccess([
            'is_connected' => true,
            'telegram_chat_id' => (string) $user->telegram_chat_id,
        ]);
    }

    private function validatedInitData(Request $request): string
    {
        return $request->validate([
            'init_data' => ['required', 'string', 'max:8192'],
        ])['init_data'];
    }
}
