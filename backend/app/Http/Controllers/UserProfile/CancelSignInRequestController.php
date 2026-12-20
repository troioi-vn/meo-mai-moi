<?php

declare(strict_types=1);

namespace App\Http\Controllers\UserProfile;

use App\Http\Controllers\Controller;
use App\Services\SignInMethods;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Delete(
    path: '/api/sign-in/request',
    summary: 'Cancel a provider request',
    tags: ['Sign In'],
    security: [['sanctum' => []]],
    responses: [
        new OA\Response(response: 204, description: 'Success'),
        new OA\Response(response: 422, description: 'Invalid request'),
    ]
)]
class CancelSignInRequestController extends Controller
{
    public function __invoke(Request $request, SignInMethods $methods): JsonResponse
    {
        $methods->cancel($request->user(), session()->getId());

        return response()->json(null, 204);
    }
}
