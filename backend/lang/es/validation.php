<?php

declare(strict_types=1);

return [
    /*
    |--------------------------------------------------------------------------
    | Custom Validation Messages
    |--------------------------------------------------------------------------
    |
    | These are custom validation messages used across the application.
    | Laravel's built-in validation messages are in the framework.
    |
    */

    'custom' => [
        'altcha' => [
            'required' => 'Completa la verificación antispam.',
        ],

        'email' => [
            'required' => 'El correo electrónico es obligatorio.',
            'email' => 'Ingresa un correo electrónico válido.',
            'unique' => 'Este correo electrónico ya está registrado.',
            'exists' => 'No encontramos ninguna cuenta con este correo electrónico.',
        ],

        'password' => [
            'required' => 'La contraseña es obligatoria.',
            'min' => 'La contraseña debe tener al menos :min caracteres.',
            'confirmed' => 'La confirmación de la contraseña no coincide.',
            'current_password' => 'La contraseña actual es incorrecta.',
        ],

        'current_password' => [
            'required' => 'Ingresa tu contraseña para confirmar la eliminación de la cuenta.',
        ],

        'name' => [
            'required' => 'El nombre es obligatorio.',
            'min' => 'El nombre debe tener al menos :min caracteres.',
            'max' => 'El nombre no puede superar los :max caracteres.',
        ],

        'phone_number' => [
            'regex' => 'El número de teléfono contiene caracteres no válidos.',
        ],
    ],

    'password_messages' => [
        'required' => 'La contraseña es obligatoria.',
        'min' => 'La contraseña debe tener al menos :min caracteres.',
        'confirmed' => 'La confirmación de la contraseña no coincide.',
        'current_incorrect' => 'La contraseña actual es incorrecta.',
        'required_for_deletion' => 'Ingresa tu contraseña para confirmar la eliminación de la cuenta.',
        'no_password_set' => 'Esta cuenta no tiene contraseña. Usa la opción para restablecerla y crea una.',
    ],
];
