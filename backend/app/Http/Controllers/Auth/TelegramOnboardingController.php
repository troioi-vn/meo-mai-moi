<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Services\Telegram\TelegramIdentityConflict;
use App\Services\Telegram\TelegramOnboarding;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/auth/telegram/onboarding',
    summary: 'Continue a first Telegram visit in the initiating or OAuth session',
    tags: ['Authentication'],
    requestBody: new OA\RequestBody(required: true, content: new OA\JsonContent(
        required: ['token', 'action'], properties: [
            new OA\Property(property: 'token', type: 'string'),
            new OA\Property(property: 'action', type: 'string', enum: ['status', 'existing', 'create', 'confirm', 'cancel', 'resume']),
            new OA\Property(property: 'account_id', type: 'integer'),
        ]
    )),
    responses: [
        new OA\Response(response: 200, description: 'Next step', content: new OA\JsonContent(properties: [
            new OA\Property(property: 'success', type: 'boolean'),
            new OA\Property(property: 'data', type: 'object', required: ['step'], properties: [
                new OA\Property(property: 'step', type: 'string', enum: ['choice', 'existing', 'created', 'confirm', 'linked', 'cancelled']),
                new OA\Property(property: 'telegram', type: 'string'),
                new OA\Property(property: 'account', type: 'string'),
                new OA\Property(property: 'account_id', type: 'integer'),
                new OA\Property(property: 'redirect', type: 'string', nullable: true),
            ]),
        ])),
        new OA\Response(response: 409, description: 'Expired request or conflicting identity'),
        new OA\Response(response: 422, description: 'Invalid request'),
    ]
)]
class TelegramOnboardingController
{
    use ApiResponseTrait;

    public function __invoke(Request $request, TelegramOnboarding $onboarding): JsonResponse
    {
        $input = $request->validate([
            'token' => ['required', 'alpha_num:ascii', 'size:40'],
            'action' => ['required', 'in:status,existing,create,confirm,cancel,resume'],
            'account_id' => ['required_if:action,confirm', 'integer'],
        ]);
        $token = $input['token'];
        $session = $request->session();
        $origin = $token === $session->get('telegram_origin');
        $account = $session->get('telegram_account');
        $guard = Auth::guard('web');

        try {
            if (! $origin && ($token !== $session->get('google_onboarding') || in_array($input['action'], ['create', 'existing', 'resume'], true))) {
                throw new TelegramIdentityConflict('invalid_token');
            }
            $result = $onboarding->act($token, $input['action'], $guard->user(), $account, $input['account_id'] ?? null, $origin);
        } catch (TelegramIdentityConflict $e) {
            return $this->sendError(__('signin.'.($e->reason === 'invalid_token' ? 'expired' : 'conflict')), 409);
        }

        if (isset($result['login'])) {
            $guard->login($result['login'], true);
            $session->regenerate();
            unset($result['login']);
        }

        return $this->sendSuccess($result)->header('Cache-Control', 'no-store');
    }
}
