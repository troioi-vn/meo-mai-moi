<?php

declare(strict_types=1);

namespace App\Http\Controllers\UserProfile;

use App\Http\Controllers\Controller;
use App\Services\SignInMethods;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Get(
    path: '/api/sign-in/methods',
    summary: 'List sign-in methods and any pending confirmation',
    tags: ['Sign In'],
    security: [['sanctum' => []]],
    responses: [
        new OA\Response(response: 200, description: 'OK',
            content: new OA\JsonContent(required: ['data'],
                properties: [
                    new OA\Property(property: 'data', type: 'object', required: ['account_id', 'email', 'google_connected', 'google', 'telegram', 'pending_email', 'password', 'request'],
                        properties: [
                            new OA\Property(property: 'account_id', type: 'integer'),
                            new OA\Property(property: 'email', type: 'string', nullable: true),
                            new OA\Property(property: 'google_connected', type: 'boolean'),
                            new OA\Property(property: 'google', type: 'string', nullable: true),
                            new OA\Property(property: 'telegram', type: 'string', nullable: true),
                            new OA\Property(property: 'pending_email', type: 'string', nullable: true),
                            new OA\Property(property: 'password', type: 'boolean'),
                            new OA\Property(property: 'request', type: 'object', nullable: true,
                                required: ['action', 'provider', 'identity', 'confirmation', 'error'],
                                properties: [
                                    new OA\Property(property: 'action', type: 'string', enum: ['connect', 'remove-telegram', 'remove-google', 'remove-password', 'delete']),
                                    new OA\Property(property: 'provider', type: 'string', enum: ['google', 'telegram']),
                                    new OA\Property(property: 'identity', type: 'string', nullable: true),
                                    new OA\Property(property: 'confirmation', type: 'string', nullable: true),
                                    new OA\Property(property: 'error', type: 'string', nullable: true),
                                ])]),
                ])),
        new OA\Response(response: 422, description: 'Invalid request'),
    ]
)]
class ShowSignInMethodsController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(Request $request, SignInMethods $methods): JsonResponse
    {
        return $this->sendSuccess($methods->status($request->user(), session()->getId()));
    }
}
