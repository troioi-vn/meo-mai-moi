<?php

declare(strict_types=1);

namespace App\OpenApi\Schemas;

use OpenApi\Attributes as OA;

#[OA\Schema(
    schema: 'PlacementPetSnapshot',
    required: ['id', 'name'],
    properties: [
        new OA\Property(property: 'id', type: 'integer'),
        new OA\Property(property: 'name', type: 'string'),
        new OA\Property(property: 'photo_url', type: 'string', nullable: true),
        new OA\Property(
            property: 'pet_type',
            required: ['id', 'name', 'slug'],
            properties: [
                new OA\Property(property: 'id', type: 'integer'),
                new OA\Property(property: 'name', type: 'string'),
                new OA\Property(property: 'slug', type: 'string'),
            ],
            type: 'object',
            nullable: true,
        ),
        new OA\Property(property: 'city', nullable: true, oneOf: [
            new OA\Schema(type: 'string'),
            new OA\Schema(
                required: ['id', 'name'],
                properties: [
                    new OA\Property(property: 'id', type: 'integer'),
                    new OA\Property(property: 'name', type: 'string'),
                ],
                type: 'object',
            ),
        ]),
        new OA\Property(property: 'city_name', description: 'Localized name of the approved city', type: 'string', nullable: true),
        new OA\Property(property: 'country', type: 'string', nullable: true),
        new OA\Property(property: 'state', type: 'string', nullable: true),
    ],
    type: 'object',
)]
class PlacementPetSnapshotSchema {}
