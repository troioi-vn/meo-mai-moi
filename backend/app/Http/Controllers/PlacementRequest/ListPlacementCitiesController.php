<?php

declare(strict_types=1);

namespace App\Http\Controllers\PlacementRequest;

use App\Http\Controllers\Controller;
use App\Http\Resources\CityPlacementResource;
use App\Services\Seo\CityListingService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use OpenApi\Attributes as OA;

#[OA\Get(
    path: '/api/placement-cities',
    summary: 'List cities with indexable placement pages',
    tags: ['Placement Cities'],
    responses: [
        new OA\Response(
            response: 200,
            description: 'Indexable city pages',
            content: new OA\JsonContent(properties: [
                new OA\Property(property: 'data', type: 'array', items: new OA\Items(ref: '#/components/schemas/CityPlacement')),
            ], type: 'object'),
        ),
    ],
)]
class ListPlacementCitiesController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(CityListingService $cities): JsonResponse
    {
        return $this->sendSuccess(CityPlacementResource::collection($cities->indexable()));
    }
}
