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
            content: new OA\JsonContent(ref: '#/components/schemas/SignInMethodsResponse')),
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
