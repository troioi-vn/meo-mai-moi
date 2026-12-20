<?php

return [
    'oidc' => [
        'enabled' => env('TELEGRAM_OIDC_ENABLED', false),
        'client_id' => env('TELEGRAM_OIDC_CLIENT_ID'),
        'client_secret' => env('TELEGRAM_OIDC_CLIENT_SECRET'),
    ],
    'user_bot' => [
        'token' => env('TELEGRAM_USER_BOT_TOKEN'),
        'username' => env('TELEGRAM_USER_BOT_USERNAME'),
        'webhook_secret_token' => env('TELEGRAM_USER_BOT_WEBHOOK_SECRET_TOKEN'),
    ],
];
