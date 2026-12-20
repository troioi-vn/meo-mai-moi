<?php

declare(strict_types=1);

namespace App\Http\Controllers\UserProfile;

use App\Http\Controllers\Controller;
use App\Services\PendingEmailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use OpenApi\Attributes as OA;

#[OA\Delete(
    path: '/api/sign-in/email',
    summary: 'Cancel a pending address',
    tags: ['Sign In'],
    security: [['sanctum' => []]],
    responses: [
        new OA\Response(response: 204, description: 'Success'),
        new OA\Response(response: 422, description: 'Invalid request'),
    ]
)]
class CancelPendingEmailController extends Controller
{
    public function __invoke(Request $request, PendingEmailService $emails): JsonResponse
    {
        $emails->cancel($request->user());

        return response()->json(null, 204);
    }
}
