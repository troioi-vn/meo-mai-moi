<?php

declare(strict_types=1);

return [
    'default_name' => 'Camada, :date',
    'placeholders' => [
        'cat' => 'Gatito :number',
        'dog' => 'Cachorro :number',
    ],
    'errors' => [
        'unsupported_type' => 'Este tipo de mascota no admite camadas.',
        'not_member' => 'Esta mascota no pertenece a la camada.',
    ],
];
