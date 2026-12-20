<?php

declare(strict_types=1);

namespace App\Http\Controllers\UserProfile;

use App\Http\Controllers\Controller;
use App\Services\PendingEmailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/sign-in/email',
    summary: 'Send or replace the email and password setup link',
    tags: ['Sign In'],
    security: [['sanctum' => []]],
    requestBody: new OA\RequestBody(required: true,
        content: new OA\JsonContent(required: ['email'],
            properties: [
                new OA\Property(property: 'email', type: 'string'),
            ])),
    responses: [
        new OA\Response(response: 204, description: 'Success'),
        new OA\Response(response: 422, description: 'Invalid request'),
    ]
)]
class SendPendingEmailController extends Controller
{
    public function __invoke(Request $request, PendingEmailService $emails): JsonResponse
    {
        $data = $request->validate(['email' => 'required|string|email|max:255']);
        $emails->send($request->user(), $data['email']);

        return response()->json(null, 204);
    }
}
