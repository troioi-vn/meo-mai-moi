<?php

declare(strict_types=1);

namespace App\Http\Controllers\UserProfile;

use App\Http\Controllers\Controller;
use App\Services\SettingsService;
use App\Services\SignInMethods;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/sign-in/request',
    summary: 'Ask a provider to verify an identity',
    tags: ['Sign In'],
    security: [['sanctum' => []]],
    requestBody: new OA\RequestBody(required: true,
        content: new OA\JsonContent(required: ['action', 'provider'],
            properties: [
                new OA\Property(property: 'action', type: 'string', enum: ['connect', 'remove-telegram', 'remove-google', 'remove-password', 'delete']),
                new OA\Property(property: 'provider', type: 'string', enum: ['google', 'telegram']),
            ])),
    responses: [
        new OA\Response(response: 200, description: 'OK',
            content: new OA\JsonContent(required: ['data'],
                properties: [
                    new OA\Property(property: 'data', type: 'object', required: ['url'],
                        properties: [
                            new OA\Property(property: 'url', type: 'string'),
                        ])])),
        new OA\Response(response: 422, description: 'Invalid request'),
        new OA\Response(response: 503, description: 'Telegram confirmation unavailable'),
    ]
)]
class StartSignInRequestController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(Request $request, SignInMethods $methods, SettingsService $settings): JsonResponse
    {
        $data = $request->validate(['provider' => 'required|in:telegram,google', 'action' => 'required|in:connect,remove-google,remove-telegram,remove-password,delete']);
        $bot = $data['provider'] === 'telegram' ? $settings->getTelegramBotUsername() : null;
        if ($data['provider'] === 'telegram' && (! $bot || blank(config('telegram.user_bot.webhook_secret_token')))) {
            return $this->sendError(__('messages.telegram.confirmation_unavailable'), 503);
        }
        $token = $methods->start($request->user(), session()->getId(), $data['provider'], $data['action']);

        return $this->sendSuccess(['url' => $data['provider'] === 'telegram' ? "https://t.me/{$bot}?start={$token}" : route('google.redirect', ['proof' => $token])]);
    }
}
