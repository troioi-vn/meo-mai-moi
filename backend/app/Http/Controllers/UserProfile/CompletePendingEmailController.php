<?php

declare(strict_types=1);

namespace App\Http\Controllers\UserProfile;

use App\Actions\Fortify\PasswordValidationRules;
use App\Http\Controllers\Controller;
use App\Services\PendingEmailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/sign-in/email/complete',
    summary: 'Verify the address and set the initial password',
    tags: ['Sign In'],
    requestBody: new OA\RequestBody(required: true,
        content: new OA\JsonContent(required: ['email', 'token', 'password', 'password_confirmation'],
            properties: [
                new OA\Property(property: 'email', type: 'string'),
                new OA\Property(property: 'token', type: 'string'),
                new OA\Property(property: 'password', type: 'string'),
                new OA\Property(property: 'password_confirmation', type: 'string'),
            ])),
    responses: [
        new OA\Response(response: 204, description: 'Success'),
        new OA\Response(response: 422, description: 'Invalid request'),
    ]
)]
class CompletePendingEmailController extends Controller
{
    use PasswordValidationRules;

    public function __invoke(Request $request, PendingEmailService $emails): JsonResponse
    {
        $data = $request->validate(['email' => 'required|string|email|max:255', 'token' => 'required|string|size:64', 'password' => $this->passwordRules()]);
        $emails->complete($data['email'], $data['token'], $data['password'], $request->user('web'));
        if ($request->user('web')) {
            $request->user('web')->refresh();
            if ($request->hasSession()) {
                $request->session()->forget('password_hash_web');
            }
        }

        return response()->json(null, 204);
    }
}
