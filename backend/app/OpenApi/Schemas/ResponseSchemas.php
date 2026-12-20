<?php

declare(strict_types=1);

namespace App\OpenApi\Schemas;

use OpenApi\Attributes as OA;

/**
 * These schemas provide standard envelopes for API responses.
 * Since OpenAPI 3.0 does not support generics, we define common response shapes here.
 */
#[OA\Schema(
    schema: 'ApiErrorResponse',
    title: 'API Error Response',
    properties: [
        new OA\Property(property: 'error', type: 'string', example: 'Something went wrong'),
    ]
)]
#[OA\Schema(
    schema: 'ApiErrorMessageResponse',
    title: 'API Error Message Response',
    properties: [
        new OA\Property(property: 'success', type: 'boolean', example: false),
        new OA\Property(property: 'message', type: 'string', example: 'Something went wrong'),
        new OA\Property(property: 'error', type: 'string', example: 'Something went wrong'),
    ]
)]
#[OA\Schema(
    schema: 'ApiMessageResponse',
    title: 'API Message Response',
    properties: [
        new OA\Property(property: 'success', type: 'boolean', example: true),
        new OA\Property(property: 'message', type: 'string', example: 'Operation successful'),
    ]
)]
#[OA\Schema(
    schema: 'ApiSuccessMessageResponse',
    title: 'API Success Message Response',
    properties: [
        new OA\Property(property: 'success', type: 'boolean', example: true),
        new OA\Property(property: 'data', type: 'string', nullable: true, example: null),
        new OA\Property(property: 'message', type: 'string', example: 'Operation successful'),
    ]
)]
#[OA\Schema(
    schema: 'ApiEmptyDataResponse',
    title: 'API Empty Data Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'array',
            items: new OA\Items(type: 'object')
        ),
    ]
)]
#[OA\Schema(
    schema: 'PetResponse',
    title: 'Pet Response',
    properties: [
        new OA\Property(property: 'data', ref: '#/components/schemas/Pet'),
    ]
)]
#[OA\Schema(
    schema: 'PetTypeArrayResponse',
    title: 'Pet Type Array Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'array',
            items: new OA\Items(
                type: 'object',
                properties: [
                    new OA\Property(property: 'id', type: 'integer', example: 1),
                    new OA\Property(property: 'name', type: 'string', example: 'Cat'),
                    new OA\Property(property: 'slug', type: 'string', example: 'cat'),
                    new OA\Property(property: 'description', type: 'string', example: 'Feline companions'),
                    new OA\Property(property: 'supports_litters', type: 'boolean', example: true),
                ]
            )
        ),
    ]
)]
#[OA\Schema(
    schema: 'PetArrayResponse',
    title: 'Pet Array Response',
    properties: [
        new OA\Property(property: 'data', type: 'array', items: new OA\Items(ref: '#/components/schemas/Pet')),
    ]
)]
#[OA\Schema(
    schema: 'PetSectionsResponse',
    title: 'Pet Sections Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(property: 'owned', type: 'array', items: new OA\Items(ref: '#/components/schemas/Pet')),
                new OA\Property(property: 'fostering_active', type: 'array', items: new OA\Items(ref: '#/components/schemas/Pet')),
                new OA\Property(property: 'shared', type: 'array', items: new OA\Items(ref: '#/components/schemas/Pet')),
                new OA\Property(property: 'fostering_past', type: 'array', items: new OA\Items(ref: '#/components/schemas/Pet')),
                new OA\Property(
                    property: 'group_past',
                    type: 'array',
                    description: 'Pets this Group once held and no longer does, such as those it rehomed. Always present; empty outside Group context.',
                    items: new OA\Items(ref: '#/components/schemas/Pet')
                ),
                new OA\Property(
                    property: 'context',
                    type: 'object',
                    properties: [
                        new OA\Property(property: 'type', type: 'string', enum: ['all', 'group']),
                        new OA\Property(property: 'group_id', type: 'integer', nullable: true),
                        new OA\Property(property: 'group_name', type: 'string', nullable: true),
                    ]
                ),
            ]
        ),
    ]
)]
#[OA\Schema(
    schema: 'PublicPetResponse',
    title: 'Public Pet Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(property: 'id', type: 'integer'),
                new OA\Property(property: 'name', type: 'string'),
                new OA\Property(property: 'sex', type: 'string'),
                new OA\Property(property: 'birthday_precision', type: 'string'),
                new OA\Property(property: 'birthday_year', type: 'integer', nullable: true),
                new OA\Property(property: 'birthday_month', type: 'integer', nullable: true),
                new OA\Property(property: 'birthday_day', type: 'integer', nullable: true),
                new OA\Property(property: 'country', type: 'string'),
                new OA\Property(property: 'state', type: 'string', nullable: true),
                new OA\Property(property: 'city', type: 'string', nullable: true),
                new OA\Property(property: 'description', type: 'string'),
                new OA\Property(property: 'description_locale', type: 'string', nullable: true),
                new OA\Property(property: 'description_translation', ref: '#/components/schemas/ContentTranslation', nullable: true),
                new OA\Property(property: 'status', type: 'string'),
                new OA\Property(property: 'pet_type_id', type: 'integer'),
                new OA\Property(property: 'photo_url', type: 'string', nullable: true),
                new OA\Property(property: 'photos', type: 'array', items: new OA\Items(type: 'object')),
                new OA\Property(property: 'pet_type', type: 'object'),
                new OA\Property(property: 'categories', type: 'array', items: new OA\Items(type: 'object')),
                new OA\Property(property: 'placement_requests', type: 'array', items: new OA\Items(type: 'object')),
                new OA\Property(
                    property: 'viewer_permissions',
                    type: 'object',
                    properties: [
                        new OA\Property(property: 'is_owner', type: 'boolean'),
                        new OA\Property(property: 'is_viewer', type: 'boolean'),
                        new OA\Property(property: 'has_active_relationship', type: 'boolean'),
                    ]
                ),
            ]
        ),
    ]
)]
#[OA\Schema(
    schema: 'UserResponse',
    title: 'User Response',
    properties: [
        new OA\Property(property: 'data', ref: '#/components/schemas/User'),
    ]
)]
#[OA\Schema(
    schema: 'CategoryArrayResponse',
    title: 'Category Array Response',
    properties: [
        new OA\Property(property: 'data', type: 'array', items: new OA\Items(ref: '#/components/schemas/Category')),
    ]
)]
#[OA\Schema(
    schema: 'CategoryResponse',
    title: 'Category Response',
    properties: [
        new OA\Property(property: 'data', ref: '#/components/schemas/Category'),
    ]
)]
#[OA\Schema(
    schema: 'HelperProfileResponse',
    title: 'Helper Profile Response',
    properties: [
        new OA\Property(property: 'data', ref: '#/components/schemas/HelperProfile'),
    ]
)]
#[OA\Schema(
    schema: 'HelperProfileArrayResponse',
    title: 'Helper Profile Array Response',
    properties: [
        new OA\Property(property: 'data', type: 'array', items: new OA\Items(ref: '#/components/schemas/HelperProfile')),
    ]
)]
#[OA\Schema(
    schema: 'PlacementRequestResponse_Schema',
    title: 'Placement Request Response Envelope',
    properties: [
        new OA\Property(property: 'data', ref: '#/components/schemas/PlacementRequest'),
    ]
)]
#[OA\Schema(
    schema: 'TransferRequestResponse',
    title: 'Transfer Request Response',
    properties: [
        new OA\Property(property: 'data', ref: '#/components/schemas/TransferRequest'),
    ]
)]
#[OA\Schema(
    schema: 'MessageResponse',
    title: 'Message Response',
    properties: [
        new OA\Property(property: 'data', ref: '#/components/schemas/Message'),
    ]
)]
#[OA\Schema(
    schema: 'MessageArrayResponse',
    title: 'Message Array Response',
    properties: [
        new OA\Property(property: 'data', type: 'array', items: new OA\Items(ref: '#/components/schemas/Message')),
    ]
)]
#[OA\Schema(
    schema: 'WeightHistoryArrayResponse',
    title: 'Weight History Array Response',
    properties: [
        new OA\Property(property: 'data', type: 'array', items: new OA\Items(ref: '#/components/schemas/WeightHistory')),
    ]
)]
#[OA\Schema(
    schema: 'VaccinationRecordArrayResponse',
    title: 'Vaccination Record Array Response',
    properties: [
        new OA\Property(property: 'data', type: 'array', items: new OA\Items(ref: '#/components/schemas/VaccinationRecord')),
    ]
)]
#[OA\Schema(
    schema: 'EmailExistsResponse',
    title: 'Email Exists Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(property: 'exists', type: 'boolean', example: true),
            ]
        ),
    ]
)]
#[OA\Schema(
    schema: 'VerificationStatusResponse',
    title: 'Verification Status Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(property: 'verified', type: 'boolean', example: true),
                new OA\Property(property: 'email', type: 'string', example: 'user@example.com'),
            ]
        ),
    ]
)]
#[OA\Schema(
    schema: 'EmailConfigurationStatusResponse',
    title: 'Email Configuration Status Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(property: 'enabled', type: 'boolean', example: true),
                new OA\Property(property: 'provider', type: 'string', nullable: true, example: 'smtp'),
                new OA\Property(property: 'from_address', type: 'string', nullable: true, example: 'noreply@example.com'),
                new OA\Property(property: 'status', type: 'string', example: 'active'),
            ]
        ),
    ]
)]
#[OA\Schema(
    schema: 'TelegramMiniAppResponse',
    required: ['data'],
    properties: [
        new OA\Property(property: 'success', type: 'boolean'),
        new OA\Property(property: 'data', type: 'object', properties: [
            new OA\Property(property: 'onboarding', type: 'string'),
            new OA\Property(property: 'created', type: 'boolean'),
            new OA\Property(property: 'linked_telegram', type: 'boolean'),
            new OA\Property(property: 'user', type: 'object', properties: [
                new OA\Property(property: 'id', type: 'integer'),
                new OA\Property(property: 'name', type: 'string'),
                new OA\Property(property: 'email', type: 'string'),
                new OA\Property(property: 'email_verified_at', type: 'string', format: 'date-time', nullable: true),
            ]),
        ]),
    ]
)]
#[OA\Schema(
    schema: 'TelegramOnboardingResponse',
    required: ['data'],
    properties: [
        new OA\Property(property: 'success', type: 'boolean'),
        new OA\Property(property: 'data', type: 'object', required: ['step'], properties: [
            new OA\Property(property: 'step', type: 'string', enum: ['choice', 'existing', 'created', 'confirm', 'linked', 'cancelled']),
            new OA\Property(property: 'telegram', type: 'string'),
            new OA\Property(property: 'account', type: 'string'),
            new OA\Property(property: 'account_id', type: 'integer'),
            new OA\Property(property: 'redirect', type: 'string', nullable: true),
        ]),
    ]
)]
#[OA\Schema(
    schema: 'SignInMethodsResponse',
    required: ['data'],
    properties: [
        new OA\Property(property: 'data', type: 'object', required: ['account_id', 'email', 'google_connected', 'google', 'telegram', 'pending_email', 'password', 'request'],
            properties: [
                new OA\Property(property: 'account_id', type: 'integer'),
                new OA\Property(property: 'email', type: 'string', nullable: true),
                new OA\Property(property: 'google_connected', type: 'boolean'),
                new OA\Property(property: 'google', type: 'string', nullable: true),
                new OA\Property(property: 'telegram', type: 'string', nullable: true),
                new OA\Property(property: 'pending_email', type: 'string', nullable: true),
                new OA\Property(property: 'password', type: 'boolean'),
                new OA\Property(property: 'request', type: 'object', nullable: true,
                    required: ['action', 'provider', 'identity', 'confirmation', 'error'],
                    properties: [
                        new OA\Property(property: 'action', type: 'string', enum: ['connect', 'remove-telegram', 'remove-google', 'remove-password', 'delete']),
                        new OA\Property(property: 'provider', type: 'string', enum: ['google', 'telegram']),
                        new OA\Property(property: 'identity', type: 'string', nullable: true),
                        new OA\Property(property: 'confirmation', type: 'string', nullable: true),
                        new OA\Property(property: 'error', type: 'string', nullable: true),
                    ])]),
    ]
)]
#[OA\Schema(
    schema: 'SignInRequestResponse',
    required: ['data'],
    properties: [
        new OA\Property(property: 'data', type: 'object', required: ['url'],
            properties: [
                new OA\Property(property: 'oidc', type: 'boolean'),
                new OA\Property(property: 'url', type: 'string'),
            ])]
)]
#[OA\Schema(
    schema: 'VerificationNotificationResponse',
    title: 'Verification Notification Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(property: 'message', type: 'string', example: 'Verification email sent'),
                new OA\Property(property: 'email_sent', type: 'boolean', example: true),
            ]
        ),
    ]
)]
#[OA\Schema(
    schema: 'EmailVerificationResponse',
    title: 'Email Verification Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(property: 'message', type: 'string', example: 'Email verified successfully'),
                new OA\Property(property: 'verified', type: 'boolean', example: true),
            ]
        ),
    ]
)]
#[OA\Schema(
    schema: 'HealthResponse',
    title: 'Health Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(property: 'status', type: 'string', enum: ['ok', 'degraded'], example: 'ok'),
                new OA\Property(property: 'problems', type: 'array', items: new OA\Items(type: 'string', enum: ['database', 'queue']), example: []),
            ]
        ),
    ]
)]
#[OA\Schema(
    schema: 'VersionResponse',
    title: 'Version Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(property: 'version', type: 'string', example: 'v1.0.0'),
            ]
        ),
    ]
)]
#[OA\Schema(
    schema: 'ImpersonationLeaveResponse',
    title: 'Impersonation Leave Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(
                    property: 'back_to',
                    type: 'string',
                    nullable: true,
                    description: 'Absolute URL of the admin panel the impersonation was started from. The admin panel sits on a different domain, so the client cannot derive this itself.',
                    example: 'https://admin.example.com/'
                ),
                new OA\Property(property: 'message', type: 'string', example: 'Impersonation ended'),
            ]
        ),
    ]
)]
#[OA\Schema(
    schema: 'ImpersonationStatusResponse',
    title: 'Impersonation Status Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(property: 'is_impersonating', type: 'boolean', example: true),
                new OA\Property(
                    property: 'impersonator',
                    type: 'object',
                    nullable: true,
                    properties: [
                        new OA\Property(property: 'id', type: 'integer', example: 1),
                        new OA\Property(property: 'name', type: 'string', example: 'Admin User'),
                        new OA\Property(property: 'can_access_admin', type: 'boolean', example: true),
                    ]
                ),
                new OA\Property(
                    property: 'impersonated_user',
                    type: 'object',
                    nullable: true,
                    properties: [
                        new OA\Property(property: 'id', type: 'integer', example: 2),
                        new OA\Property(property: 'name', type: 'string', example: 'Impersonated User'),
                    ]
                ),
            ]
        ),
    ]
)]
#[OA\Schema(
    schema: 'UnifiedNotificationsResponse',
    title: 'Unified Notifications Response',
    properties: [
        new OA\Property(
            property: 'data',
            type: 'object',
            properties: [
                new OA\Property(
                    property: 'bell_notifications',
                    type: 'array',
                    items: new OA\Items(ref: '#/components/schemas/AppNotification')
                ),
                new OA\Property(property: 'unread_bell_count', type: 'integer', example: 5),
                new OA\Property(property: 'unread_message_count', type: 'integer', example: 2),
            ]
        ),
    ]
)]
class ResponseSchemas {}
