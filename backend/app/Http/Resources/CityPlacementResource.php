<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Services\Seo\CityListings;
use App\Services\Seo\ShellMetaService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use OpenApi\Attributes as OA;

#[OA\Schema(
    schema: 'CityPlacement',
    required: ['city_id', 'path', 'title'],
    properties: [
        new OA\Property(property: 'city_id', type: 'integer'),
        new OA\Property(property: 'path', type: 'string', example: '/requests/in/vn/nha-trang'),
        new OA\Property(property: 'title', type: 'string', example: 'Cats looking for a home in Nha Trang'),
    ],
    type: 'object',
)]
class CityPlacementResource extends JsonResource
{
    public function __construct(CityListings $listings)
    {
        parent::__construct($listings);
    }

    /** @return array{city_id: int, path: string, title: string} */
    public function toArray(Request $request): array
    {
        /** @var CityListings $listings */
        $listings = $this->resource;

        return [
            'city_id' => $listings->city->id,
            'path' => route('city-placements.shell', [
                'country' => $listings->countrySegment(),
                'city' => $listings->city->slug,
            ], absolute: false),
            'title' => app(ShellMetaService::class)->cityListingsTitle($listings),
        ];
    }
}
