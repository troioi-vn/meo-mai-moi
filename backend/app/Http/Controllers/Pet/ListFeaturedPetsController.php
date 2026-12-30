<?php

declare(strict_types=1);

namespace App\Http\Controllers\Pet;

use App\Enums\PetStatus;
use App\Enums\PlacementRequestStatus;
use App\Http\Controllers\Controller;
use App\Models\Pet;
use App\Traits\ApiResponseTrait;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use OpenApi\Attributes as OA;

#[OA\Get(
    path: '/api/pets/featured',
    summary: 'Get a list of featured pets',
    tags: ['Pets'],
    responses: [
        new OA\Response(
            response: 200,
            description: 'A list of featured pets',
            content: new OA\JsonContent(ref: '#/components/schemas/PetArrayResponse')
        ),
    ]
)]
class ListFeaturedPetsController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(): JsonResponse
    {
        // Three random pets that guests may already open: lost, or listed for
        // placement. Everything else is private to its owner.
        $featuredPets = Pet::whereNotIn('status', [PetStatus::DECEASED, PetStatus::ARCHIVED, PetStatus::DELETED])
            ->where(fn (Builder $query) => $query
                ->where('status', PetStatus::LOST)
                ->orWhereHas('placementRequests', fn (Builder $requests) => $requests
                    ->where('status', PlacementRequestStatus::OPEN)))
            ->with('petType')
            ->inRandomOrder()
            ->limit(3)
            ->get();
        // `photos` is the public shape; reading it loads the raw `media` rows.
        $featuredPets->each->makeHidden(['address', 'media']);

        return $this->sendSuccess($featuredPets);
    }
}
