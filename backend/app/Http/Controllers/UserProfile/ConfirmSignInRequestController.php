<?php

declare(strict_types=1);

namespace App\Http\Controllers\UserProfile;

use App\Http\Controllers\Controller;
use App\Services\SignInMethods;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/sign-in/confirm',
    summary: 'Confirm a connection, removal or account deletion',
    tags: ['Sign In'],
    security: [['sanctum' => []]],
    requestBody: new OA\RequestBody(required: true,
        content: new OA\JsonContent(required: ['action'],
            properties: [
                new OA\Property(property: 'action', type: 'string', enum: ['connect', 'remove-telegram', 'remove-google', 'remove-password', 'delete']),
                new OA\Property(property: 'confirmation', type: 'string'),
                new OA\Property(property: 'password', type: 'string'),
            ])),
    responses: [
        new OA\Response(response: 204, description: 'Success'),
        new OA\Response(response: 422, description: 'Invalid request'),
    ]
)]
class ConfirmSignInRequestController extends Controller
{
    public function __invoke(Request $request, SignInMethods $methods): JsonResponse
    {
        $data = $request->validate(['action' => 'required|in:connect,remove-google,remove-telegram,remove-password,delete', 'password' => 'nullable|string', 'confirmation' => 'nullable|string|size:40']);
        $methods->confirm($request->user(), session()->getId(), $data['action'], $data['confirmation'] ?? null, $data['password'] ?? null);

        return response()->json(null, 204);
    }
}
