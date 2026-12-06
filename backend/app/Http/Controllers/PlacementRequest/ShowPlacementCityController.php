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
    path: '/api/placement-cities/{country}/{city}',
    summary: 'Get an approved placement city, including when it has no open placements',
    tags: ['Placement Cities'],
    parameters: [
        new OA\Parameter(name: 'country', in: 'path', required: true, schema: new OA\Schema(type: 'string')),
        new OA\Parameter(name: 'city', in: 'path', required: true, schema: new OA\Schema(type: 'string')),
    ],
    responses: [
        new OA\Response(
            response: 200,
            description: 'Approved city page',
            content: new OA\JsonContent(properties: [
                new OA\Property(property: 'data', ref: '#/components/schemas/CityPlacement'),
            ], type: 'object'),
        ),
        new OA\Response(response: 404, description: 'City unavailable'),
    ],
)]
class ShowPlacementCityController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(string $country, string $city, CityListingService $cities): JsonResponse
    {
        $listings = $cities->find($country, $city);

        abort_if($listings === null, 404);

        return $this->sendSuccess(new CityPlacementResource($listings));
    }
}
