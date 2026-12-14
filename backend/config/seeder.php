<?php

return [
    'admin_email' => env('SEED_ADMIN_EMAIL', 'admin@catarchy.space'),
    'admin_password' => env('SEED_ADMIN_PASSWORD', 'password'),
    'fixture_domain' => env('DEMO_MAILER_PROFILE') === 'mailgun' ? 'example.invalid' : 'catarchy.space',
    'admin_name' => env('SEED_ADMIN_NAME', 'Super Admin'),
];
