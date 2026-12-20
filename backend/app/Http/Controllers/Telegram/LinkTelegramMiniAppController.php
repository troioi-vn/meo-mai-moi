<?php

declare(strict_types=1);

namespace App\Http\Controllers\Telegram;

use App\Http\Controllers\Controller;
use App\Services\SignInMethods;
use App\Services\TelegramMiniAppAuthService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/telegram/link-miniapp',
    tags: ['Telegram'],
    security: [['sanctum' => []]],
    requestBody: new OA\RequestBody(required: true, content: new OA\JsonContent(
        required: ['init_data'], properties: [new OA\Property(property: 'init_data', type: 'string')]
    )),
    responses: [
        new OA\Response(response: 204, description: 'Telegram identity ready for confirmation'),
        new OA\Response(response: 409, description: 'Telegram account conflict'),
        new OA\Response(response: 422, description: 'Invalid Telegram auth payload'),
    ]
)]
class LinkTelegramMiniAppController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(Request $request, TelegramMiniAppAuthService $telegramAuthService, SignInMethods $methods): JsonResponse
    {
        try {
            $telegramData = $telegramAuthService->verify($this->validatedInitData($request), 'link');
        } catch (\RuntimeException $e) {
            return $this->sendError($e->getMessage(), 500);
        } catch (\InvalidArgumentException $e) {
            return $this->sendError($e->getMessage(), 422);
        }

        $token = $methods->start($request->user(), session()->getId(), 'telegram', 'connect');
        $error = $methods->prove($token, 'telegram', $telegramData);
        if ($error !== null) {
            return $this->sendError(__('messages.telegram.'.$error), 409);
        }

        return response()->json(null, 204);
    }

    private function validatedInitData(Request $request): string
    {
        return $request->validate([
            'init_data' => ['required', 'string', 'max:8192'],
        ])['init_data'];
    }
}
