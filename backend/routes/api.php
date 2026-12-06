<?php

declare(strict_types=1);

use App\Http\Controllers\Admin\Users\BanUserController;
use App\Http\Controllers\Admin\Users\UnbanUserController;
use App\Http\Controllers\ApiToken\DeleteApiTokenController;
use App\Http\Controllers\ApiToken\ListApiTokensController;
use App\Http\Controllers\ApiToken\StoreApiTokenController;
use App\Http\Controllers\ApiToken\UpdateApiTokenController;
use App\Http\Controllers\Auth\CheckEmailController;
use App\Http\Controllers\Auth\CreateTelegramLoginHandshakeController;
use App\Http\Controllers\Auth\TelegramMiniAppAuthController;
use App\Http\Controllers\Auth\TelegramTokenAuthController;
use App\Http\Controllers\Category\ListCategoriesController;
use App\Http\Controllers\Category\StoreCategoryController;
use App\Http\Controllers\City\ListCitiesController;
use App\Http\Controllers\City\StoreCityController;
use App\Http\Controllers\Country\ListCountriesController;
use App\Http\Controllers\Demo\IssueDemoLoginTokenController;
use App\Http\Controllers\EmailConfigurationStatusController;
use App\Http\Controllers\EmailVerification\GetVerificationStatusController;
use App\Http\Controllers\EmailVerification\ResendVerificationEmailController;
use App\Http\Controllers\EmailVerification\VerifyEmailController;
use App\Http\Controllers\ErrorEvent\StoreErrorEventController;
use App\Http\Controllers\Finance\LedgerConfigurationController;
use App\Http\Controllers\Finance\LedgerController;
use App\Http\Controllers\Finance\LedgerInvitationController;
use App\Http\Controllers\Finance\LedgerTransactionController;
use App\Http\Controllers\Finance\ListLedgerMemberSuggestionsController;
use App\Http\Controllers\Finance\PetFinanceController;
use App\Http\Controllers\Finance\StoreLedgerMemberController;
use App\Http\Controllers\Group\AddGroupPetController;
use App\Http\Controllers\Group\AddGroupPetsController;
use App\Http\Controllers\Group\DeleteGroupController;
use App\Http\Controllers\Group\LeaveGroupController;
use App\Http\Controllers\Group\ListGroupMembersController;
use App\Http\Controllers\Group\ListGroupMemberSuggestionsController;
use App\Http\Controllers\Group\ListGroupPetsController;
use App\Http\Controllers\Group\ListGroupResourceInvitationsController;
use App\Http\Controllers\Group\ListGroupsController;
use App\Http\Controllers\Group\RemoveGroupMemberController;
use App\Http\Controllers\Group\RemoveGroupPetController;
use App\Http\Controllers\Group\RevokeGroupResourceInvitationController;
use App\Http\Controllers\Group\ShowGroupController;
use App\Http\Controllers\Group\StoreGroupController;
use App\Http\Controllers\Group\StoreGroupMemberController;
use App\Http\Controllers\Group\StoreGroupResourceInvitationController;
use App\Http\Controllers\Group\UpdateGroupController;
use App\Http\Controllers\Group\UpdateGroupMemberController;
use App\Http\Controllers\Habit\ArchiveHabitController;
use App\Http\Controllers\Habit\DeleteHabitController;
use App\Http\Controllers\Habit\GetHabitDayEntriesController;
use App\Http\Controllers\Habit\GetHabitHeatmapController;
use App\Http\Controllers\Habit\GetHabitPetSummaryController;
use App\Http\Controllers\Habit\ListHabitsController;
use App\Http\Controllers\Habit\RestoreHabitController;
use App\Http\Controllers\Habit\ShowHabitController;
use App\Http\Controllers\Habit\StoreHabitController;
use App\Http\Controllers\Habit\UpdateHabitController;
use App\Http\Controllers\Habit\UpsertHabitDayEntriesController;
use App\Http\Controllers\HelperProfile\ArchiveHelperProfileController;
use App\Http\Controllers\HelperProfile\DeleteHelperProfileController;
use App\Http\Controllers\HelperProfile\DeleteHelperProfilePhotoController;
use App\Http\Controllers\HelperProfile\ListHelperProfilesController;
use App\Http\Controllers\HelperProfile\ListPublicHelperProfilesController;
use App\Http\Controllers\HelperProfile\RestoreHelperProfileController;
use App\Http\Controllers\HelperProfile\SetPrimaryHelperProfilePhotoController;
use App\Http\Controllers\HelperProfile\ShowHelperProfileController;
use App\Http\Controllers\HelperProfile\ShowPublicHelperProfileController;
use App\Http\Controllers\HelperProfile\StoreHelperProfileController;
use App\Http\Controllers\HelperProfile\UpdateHelperProfileController;
use App\Http\Controllers\Impersonation\GetImpersonationStatusController;
use App\Http\Controllers\Impersonation\LeaveImpersonationController;
use App\Http\Controllers\Invitation\DeleteInvitationController;
use App\Http\Controllers\Invitation\GetInvitationStatsController;
use App\Http\Controllers\Invitation\ListInvitationsController;
use App\Http\Controllers\Invitation\StoreInvitationController;
use App\Http\Controllers\Invitation\ValidateInvitationCodeController;
use App\Http\Controllers\Legal\GetPlacementTermsController;
use App\Http\Controllers\Litter\RemoveLitterMemberController;
use App\Http\Controllers\Litter\ShowLitterController;
use App\Http\Controllers\Litter\SplitUpLitterController;
use App\Http\Controllers\Litter\StoreLitterController;
use App\Http\Controllers\Litter\UpdateLitterController;
use App\Http\Controllers\LocaleController;
use App\Http\Controllers\MailgunWebhookController;
use App\Http\Controllers\McpAgentClient\DeleteMcpAgentClientController;
use App\Http\Controllers\McpAgentClient\ListMcpAgentClientsController;
use App\Http\Controllers\McpAgentClient\StoreMcpAgentClientController;
use App\Http\Controllers\McpAuth\AgentTokenController as McpAgentTokenController;
use App\Http\Controllers\McpAuth\ConfirmController as McpConfirmController;
use App\Http\Controllers\McpAuth\DenyController as McpDenyController;
use App\Http\Controllers\McpAuth\ExchangeController as McpExchangeController;
use App\Http\Controllers\McpAuth\RevokeController as McpRevokeController;
use App\Http\Controllers\McpAuth\ShowSessionController as McpShowSessionController;
use App\Http\Controllers\MedicalRecord\DeleteMedicalRecordController;
use App\Http\Controllers\MedicalRecord\ListMedicalRecordsController;
use App\Http\Controllers\MedicalRecord\ShowMedicalRecordController;
use App\Http\Controllers\MedicalRecord\StoreMedicalRecordController;
use App\Http\Controllers\MedicalRecord\UpdateMedicalRecordController;
use App\Http\Controllers\MedicalRecordPhoto\DeleteMedicalRecordPhotoController;
use App\Http\Controllers\MedicalRecordPhoto\StoreMedicalRecordPhotoController;
use App\Http\Controllers\Messaging\DeleteChatController;
use App\Http\Controllers\Messaging\DeleteMessageController;
use App\Http\Controllers\Messaging\GetUnreadChatsCountController;
use App\Http\Controllers\Messaging\ListChatsController;
use App\Http\Controllers\Messaging\ListMessagesController;
use App\Http\Controllers\Messaging\MarkChatReadController;
use App\Http\Controllers\Messaging\ShowChatController;
use App\Http\Controllers\Messaging\StoreChatController;
use App\Http\Controllers\Messaging\StoreMessageController;
use App\Http\Controllers\Notification\ExecuteNotificationActionController;
use App\Http\Controllers\Notification\GetUnifiedNotificationsController;
use App\Http\Controllers\Notification\ListNotificationsController;
use App\Http\Controllers\Notification\MarkAllNotificationsReadController;
use App\Http\Controllers\Notification\MarkAsReadLegacyController;
use App\Http\Controllers\Notification\MarkNotificationReadController;
use App\Http\Controllers\NotificationPreference\GetNotificationPreferencesController;
use App\Http\Controllers\NotificationPreference\UpdateNotificationPreferencesController;
use App\Http\Controllers\PasswordResetController;
use App\Http\Controllers\Pet\DeletePetController;
use App\Http\Controllers\Pet\LeavePetController;
use App\Http\Controllers\Pet\ListFeaturedPetsController;
use App\Http\Controllers\Pet\ListMyPetsController;
use App\Http\Controllers\Pet\ListMyPetsSectionsController;
use App\Http\Controllers\Pet\ListPetRelationshipSuggestionsController;
use App\Http\Controllers\Pet\ListPetsWithPlacementRequestsController;
use App\Http\Controllers\Pet\ListPetTypesController;
use App\Http\Controllers\Pet\RemovePetUserController;
use App\Http\Controllers\Pet\ShowPetController;
use App\Http\Controllers\Pet\ShowPetSharingController;
use App\Http\Controllers\Pet\ShowPublicPetController;
use App\Http\Controllers\Pet\StorePetController;
use App\Http\Controllers\Pet\StorePetUserRelationshipController;
use App\Http\Controllers\Pet\UpdatePetController;
use App\Http\Controllers\Pet\UpdatePetStatusController;
use App\Http\Controllers\Pet\UpdatePetUserRelationshipController;
use App\Http\Controllers\PetMicrochip\DeletePetMicrochipController;
use App\Http\Controllers\PetMicrochip\ListPetMicrochipsController;
use App\Http\Controllers\PetMicrochip\ShowPetMicrochipController;
use App\Http\Controllers\PetMicrochip\StorePetMicrochipController;
use App\Http\Controllers\PetMicrochip\UpdatePetMicrochipController;
use App\Http\Controllers\PetPhoto\DeletePetPhotoController;
use App\Http\Controllers\PetPhoto\SetPrimaryPetPhotoController;
use App\Http\Controllers\PetPhoto\StorePetPhotoController;
use App\Http\Controllers\PlacementQuestion\AnswerPlacementQuestionController;
use App\Http\Controllers\PlacementQuestion\ApprovePlacementQuestionController;
use App\Http\Controllers\PlacementQuestion\HidePlacementQuestionController;
use App\Http\Controllers\PlacementQuestion\ListPlacementQuestionsController;
use App\Http\Controllers\PlacementQuestion\StorePlacementQuestionController;
use App\Http\Controllers\PlacementQuestion\TranslatePlacementQuestionController;
use App\Http\Controllers\PlacementQuestion\UnhidePlacementQuestionController;
use App\Http\Controllers\PlacementRequest\ConfirmPlacementRequestController;
use App\Http\Controllers\PlacementRequest\DeletePlacementRequestController;
use App\Http\Controllers\PlacementRequest\FinalizePlacementRequestController;
use App\Http\Controllers\PlacementRequest\GetPlacementRequestViewerContextController;
use App\Http\Controllers\PlacementRequest\ListPlacementCitiesController;
use App\Http\Controllers\PlacementRequest\RejectPlacementRequestController;
use App\Http\Controllers\PlacementRequest\ShowPlacementCityController;
use App\Http\Controllers\PlacementRequest\ShowPlacementRequestController;
use App\Http\Controllers\PlacementRequest\StorePlacementRequestController;
use App\Http\Controllers\PlacementRequestResponse\AcceptPlacementRequestResponseController;
use App\Http\Controllers\PlacementRequestResponse\CancelPlacementRequestResponseController;
use App\Http\Controllers\PlacementRequestResponse\ListPlacementRequestResponsesController;
use App\Http\Controllers\PlacementRequestResponse\RejectPlacementRequestResponseController;
use App\Http\Controllers\PlacementRequestResponse\StorePlacementRequestResponseController;
use App\Http\Controllers\PushSubscription\DeletePushSubscriptionController;
use App\Http\Controllers\PushSubscription\ListPushSubscriptionsController;
use App\Http\Controllers\PushSubscription\StorePushSubscriptionController;
use App\Http\Controllers\ResourceInvitation\AcceptResourceInvitationController;
use App\Http\Controllers\ResourceInvitation\DeclineResourceInvitationController;
use App\Http\Controllers\ResourceInvitation\ListPetResourceInvitationsController;
use App\Http\Controllers\ResourceInvitation\McpAcceptGroupInvitationController;
use App\Http\Controllers\ResourceInvitation\McpAcceptLedgerInvitationController;
use App\Http\Controllers\ResourceInvitation\McpAcceptPetInvitationController;
use App\Http\Controllers\ResourceInvitation\McpDeclineGroupInvitationController;
use App\Http\Controllers\ResourceInvitation\McpDeclineLedgerInvitationController;
use App\Http\Controllers\ResourceInvitation\McpDeclinePetInvitationController;
use App\Http\Controllers\ResourceInvitation\McpPreviewGroupInvitationController;
use App\Http\Controllers\ResourceInvitation\McpPreviewLedgerInvitationController;
use App\Http\Controllers\ResourceInvitation\McpPreviewPetInvitationController;
use App\Http\Controllers\ResourceInvitation\RevokePetResourceInvitationController;
use App\Http\Controllers\ResourceInvitation\ShowResourceInvitationController;
use App\Http\Controllers\ResourceInvitation\StorePetResourceInvitationController;
use App\Http\Controllers\Settings\GetInviteOnlyStatusController;
use App\Http\Controllers\Settings\GetPublicSettingsController;
use App\Http\Controllers\ShowHealthController;
use App\Http\Controllers\Telegram\CreateTelegramLoginHandoffController;
use App\Http\Controllers\Telegram\DisconnectTelegramController;
use App\Http\Controllers\Telegram\GenerateTelegramLinkTokenController;
use App\Http\Controllers\Telegram\GetTelegramStatusController;
use App\Http\Controllers\Telegram\LinkTelegramMiniAppController;
use App\Http\Controllers\Telegram\SendTestTelegramNotificationController;
use App\Http\Controllers\Telegram\TelegramWebhookController;
use App\Http\Controllers\TransferRequest\CancelTransferRequestController;
use App\Http\Controllers\TransferRequest\ConfirmTransferRequestController;
use App\Http\Controllers\TransferRequest\GetResponderProfileController;
use App\Http\Controllers\TransferRequest\RejectTransferRequestController;
use App\Http\Controllers\Unsubscribe\ProcessUnsubscribeController;
use App\Http\Controllers\UserProfile\DeleteAccountController;
use App\Http\Controllers\UserProfile\DeleteAvatarController;
use App\Http\Controllers\UserProfile\DeleteOwnerWeightHistoryController;
use App\Http\Controllers\UserProfile\ListOwnerWeightHistoryController;
use App\Http\Controllers\UserProfile\ShowOwnerWeightHistoryController;
use App\Http\Controllers\UserProfile\ShowProfileController;
use App\Http\Controllers\UserProfile\StoreOwnerWeightHistoryController;
use App\Http\Controllers\UserProfile\UpdateOwnerWeightHistoryController;
use App\Http\Controllers\UserProfile\UpdatePasswordController;
use App\Http\Controllers\UserProfile\UpdateProfileController;
use App\Http\Controllers\UserProfile\UploadAvatarController;
use App\Http\Controllers\VaccinationRecord\DeleteVaccinationRecordController;
use App\Http\Controllers\VaccinationRecord\ListVaccinationRecordsController;
use App\Http\Controllers\VaccinationRecord\ReactivateVaccinationRecordController;
use App\Http\Controllers\VaccinationRecord\RenewVaccinationRecordController;
use App\Http\Controllers\VaccinationRecord\ShowVaccinationRecordController;
use App\Http\Controllers\VaccinationRecord\StoreVaccinationRecordController;
use App\Http\Controllers\VaccinationRecord\UpdateVaccinationRecordController;
use App\Http\Controllers\VaccinationRecordPhoto\DeleteVaccinationRecordPhotoController;
use App\Http\Controllers\VaccinationRecordPhoto\StoreVaccinationRecordPhotoController;
use App\Http\Controllers\VersionController;
use App\Http\Controllers\WeightHistory\DeleteWeightController;
use App\Http\Controllers\WeightHistory\ListWeightHistoryController;
use App\Http\Controllers\WeightHistory\ShowWeightController;
use App\Http\Controllers\WeightHistory\StoreWeightController;
use App\Http\Controllers\WeightHistory\UpdateWeightController;
use App\Http\Middleware\ThrottleHealthCheck;
use App\Models\City;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Laravel\Fortify\Http\Controllers\NewPasswordController;
use Laravel\Fortify\Http\Controllers\PasswordResetLinkController;
use Laravel\Fortify\Http\Requests\SendPasswordResetLinkRequest;

// Keep minute-based throttles realistic in production, but smoke-friendly outside production.
$minuteThrottle = static fn (int $productionLimit): string => sprintf(
    'throttle:scoped-write-%d-per-minute',
    $productionLimit,
);

Route::get('/version', [VersionController::class, 'show']);
// Throttled on the file store: the default limiter needs the database this checks.
Route::get('/health', ShowHealthController::class)->middleware(ThrottleHealthCheck::class.':60,1');

// Locale routes
Route::get('/locale', [LocaleController::class, 'show']);
Route::put('/user/locale', [LocaleController::class, 'update'])
    ->middleware(['auth:sanctum', 'not.banned', 'idempotent', 'require.pat.ability:update,profile:write']);

// Mailgun Webhook (public, signature-verified)
Route::post('/webhooks/mailgun', [MailgunWebhookController::class, 'handle']);

// Telegram Webhook (public, called by Telegram servers)
Route::post('/webhooks/telegram', TelegramWebhookController::class);

// Email verification handled by Fortify web routes; provide API alias for tests / JSON clients
Route::get('/email/verify/{id}/{hash}', VerifyEmailController::class)
    ->middleware(['signed', 'throttle:6,1'])
    ->name('api.verification.verify');

// Password reset routes - Fortify registers these at root level:
// POST /forgot-password and POST /reset-password
// We add API-prefixed aliases for compatibility with existing tests
Route::post('/password/email', function (SendPasswordResetLinkRequest $request) {
    return app(PasswordResetLinkController::class)->store($request);
})->middleware($minuteThrottle(6));

Route::post('/password/reset', function (Request $request) {
    return app(NewPasswordController::class)->store($request);
})->middleware($minuteThrottle(6));

// Token validation endpoint for the frontend
Route::get('/password/reset/{token}', [PasswordResetController::class, 'validateToken'])
    ->name('password.reset.validate');

// Public settings endpoints
Route::get('/settings/public', GetPublicSettingsController::class);
Route::get('/settings/invite-only-status', GetInviteOnlyStatusController::class);
Route::post('/demo/login-token', IssueDemoLoginTokenController::class)->middleware('throttle:50,1');

// Public browser error ingestion (authentication optional, payload capped by its FormRequest)
Route::post('/error-events', StoreErrorEventController::class)->middleware($minuteThrottle(10));

// Legal documents (public)
Route::get('/legal/placement-terms', GetPlacementTermsController::class)
    ->withoutMiddleware([StartSession::class]);

// Public invitation validation endpoint (rate limited + validated)
Route::post('/invitations/validate', ValidateInvitationCodeController::class)->middleware(['throttle:20,1', 'validate.invitation']); // 20 requests per minute

// Unsubscribe endpoint (no auth required, rate limited to reduce token brute force)
Route::post('/unsubscribe', ProcessUnsubscribeController::class)->middleware('throttle:6,1');

Route::middleware(['auth:sanctum', 'throttle:authenticated'])->group(function (): void {
    Route::post('/email/verification-notification', ResendVerificationEmailController::class)
        ->middleware(['reject.pat', 'throttle:6,1'])
        ->name('api.verification.send');
    Route::get('/email/verification-status', GetVerificationStatusController::class)->middleware('reject.pat');
    Route::get('/email/configuration-status', [EmailConfigurationStatusController::class, 'status'])->middleware('reject.pat');
});

// Authenticated routes that don't require email verification (verification management)

// Auth routes - only checkEmail is custom, rest handled by Fortify
Route::post('/check-email', CheckEmailController::class)->middleware($minuteThrottle(5));
Route::post('/auth/telegram/handshake', CreateTelegramLoginHandshakeController::class)->middleware(['web', $minuteThrottle(10)]);
Route::post('/auth/telegram/miniapp', TelegramMiniAppAuthController::class)->middleware(['web', $minuteThrottle(20)]);
Route::post('/auth/telegram/token', TelegramTokenAuthController::class)->middleware(['web', $minuteThrottle(10)]);

// MCP gateway OAuth consent bridge
Route::get('/mcp-auth/session', McpShowSessionController::class)->middleware([$minuteThrottle(20)]);
Route::middleware(['auth:sanctum', 'throttle:authenticated'])->group(function (): void {
    Route::post('/mcp-auth/confirm', McpConfirmController::class)->middleware('reject.pat');
    Route::post('/mcp-auth/deny', McpDenyController::class)->middleware('reject.pat');
});
Route::middleware('mcp.connector')->group(function () use ($minuteThrottle): void {
    Route::post('/mcp-auth/exchange', McpExchangeController::class);
    Route::post('/mcp-auth/revoke', McpRevokeController::class);
    Route::post('/mcp-auth/agent-token', McpAgentTokenController::class)->middleware($minuteThrottle(60));
});

// Impersonation routes
Route::middleware(['auth:sanctum', 'throttle:authenticated'])->group(function (): void {
    Route::get('/impersonation/status', GetImpersonationStatusController::class)->middleware('reject.pat');
    Route::post('/impersonation/leave', LeaveImpersonationController::class)->middleware('reject.pat');
});

// Account management routes for authenticated users (email may be unverified)
Route::middleware(['auth:sanctum', 'not.banned', 'throttle:authenticated'])->group(function () use ($minuteThrottle): void {
    // Deliberately not with the other Telegram routes: those require `verified`, and being
    // trapped in an in-app webview must not depend on having verified an email address.
    Route::post('/telegram/handoff', CreateTelegramLoginHandoffController::class)
        ->middleware(['reject.pat', $minuteThrottle(10)]);

    Route::get('/users/me', ShowProfileController::class)->middleware('require.pat.ability:read,profile:read');
    Route::put('/users/me', UpdateProfileController::class)->middleware(['idempotent', 'require.pat.ability:update,profile:write']);
    Route::put('/users/me/password', UpdatePasswordController::class)->middleware('reject.pat');
    Route::delete('/users/me', DeleteAccountController::class)->middleware('require.pat.ability:delete');
    Route::post('/users/me/avatar', UploadAvatarController::class)->middleware(['idempotent', 'require.pat.ability:update,profile:write', $minuteThrottle(5)]);
    Route::delete('/users/me/avatar', DeleteAvatarController::class)->middleware(['idempotent', 'require.pat.ability:delete,profile:write']);
    Route::get('/users/me/owner-weights', ListOwnerWeightHistoryController::class)->middleware('require.pat.ability:read,profile:read');
    Route::get('/users/me/owner-weights/{ownerWeightHistory}', ShowOwnerWeightHistoryController::class)
        ->middleware('require.pat.ability:read,profile:read')
        ->whereNumber('ownerWeightHistory');
    Route::post('/users/me/owner-weights', StoreOwnerWeightHistoryController::class)->middleware(['idempotent', 'require.pat.ability:create,profile:write']);
    Route::put('/users/me/owner-weights/{ownerWeightHistory}', UpdateOwnerWeightHistoryController::class)
        ->middleware(['idempotent', 'require.pat.ability:update,profile:write'])
        ->whereNumber('ownerWeightHistory');
    Route::delete('/users/me/owner-weights/{ownerWeightHistory}', DeleteOwnerWeightHistoryController::class)
        ->middleware(['idempotent', 'require.pat.ability:delete,profile:write'])
        ->whereNumber('ownerWeightHistory');

    // SPA-friendly API token management wrappers around Jetstream token features
    Route::get('/user/api-tokens', ListApiTokensController::class)->middleware('reject.pat');
    Route::post('/user/api-tokens', StoreApiTokenController::class)->middleware('reject.pat');
    Route::put('/user/api-tokens/{tokenId}', UpdateApiTokenController::class)->middleware('reject.pat');
    Route::delete('/user/api-tokens/{tokenId}', DeleteApiTokenController::class)->middleware('reject.pat');

    // Headless MCP agent credentials (session only, like API token management)
    Route::get('/user/mcp-agent-clients', ListMcpAgentClientsController::class)->middleware('reject.pat');
    Route::post('/user/mcp-agent-clients', StoreMcpAgentClientController::class)->middleware(['reject.pat', $minuteThrottle(10)]);
    Route::delete('/user/mcp-agent-clients/{clientId}', DeleteMcpAgentClientController::class)
        ->middleware('reject.pat')
        ->whereNumber('clientId');
});

// Main application routes that require email verification
Route::middleware(['auth:sanctum', 'verified', 'not.banned', 'throttle:authenticated'])->group(function () use ($minuteThrottle): void {
    Route::get('/user', function (Request $request) {
        return response()->json(['data' => $request->user()]);
    })->middleware('reject.pat');

    // Unified notifications (requires email verification)
    Route::get('/notifications/unified', GetUnifiedNotificationsController::class)->middleware('require.pat.ability:read,notifications:read');

    // Notifications
    Route::get('/notifications', ListNotificationsController::class)->middleware('require.pat.ability:read,notifications:read');
    Route::post('/notifications/mark-as-read', MarkAsReadLegacyController::class)->middleware('require.pat.ability:update,notifications:write'); // legacy alias
    Route::post('/notifications/mark-all-read', MarkAllNotificationsReadController::class)->middleware(['idempotent', 'require.pat.ability:update,notifications:write']);
    Route::patch('/notifications/{notification}/read', MarkNotificationReadController::class)->middleware(['idempotent', 'require.pat.ability:update,notifications:write']);
    Route::post('/notifications/{notification}/actions/{actionKey}', ExecuteNotificationActionController::class)->middleware('reject.pat');

    // Push subscriptions
    Route::get('/push-subscriptions', ListPushSubscriptionsController::class)->middleware('reject.pat');
    Route::post('/push-subscriptions', StorePushSubscriptionController::class)->middleware(['reject.pat', $minuteThrottle(5)]);
    Route::delete('/push-subscriptions', DeletePushSubscriptionController::class)->middleware('reject.pat');

    // Notification preferences
    Route::get('/notification-preferences', GetNotificationPreferencesController::class)->middleware('require.pat.ability:read,notifications:read');
    Route::put('/notification-preferences', UpdateNotificationPreferencesController::class)->middleware(['idempotent', 'require.pat.ability:update,notifications:write']);

    // Telegram
    Route::get('/telegram/status', GetTelegramStatusController::class)->middleware('reject.pat');
    Route::post('/telegram/link-miniapp', LinkTelegramMiniAppController::class)->middleware('reject.pat');
    Route::post('/telegram/link-token', GenerateTelegramLinkTokenController::class)->middleware('reject.pat');
    Route::delete('/telegram/disconnect', DisconnectTelegramController::class)->middleware('reject.pat');
    Route::post('/telegram/test-notification', SendTestTelegramNotificationController::class)
        ->middleware(['reject.pat', 'admin']);

    // Invitation management routes (authenticated with rate limiting + validation)
    Route::get('/invitations', ListInvitationsController::class)->middleware('require.pat.ability:read,invitations:read');
    Route::post('/invitations', StoreInvitationController::class)->middleware(['idempotent', 'require.pat.ability:create,invitations:write', 'throttle:account-invitations-create', 'validate.invitation']); // 10 invitations per hour
    Route::delete('/invitations/{id}', DeleteInvitationController::class)->middleware(['idempotent', 'require.pat.ability:delete,invitations:write', 'throttle:account-invitations-revoke', 'validate.invitation']); // 20 revocations per hour
    Route::get('/invitations/stats', GetInvitationStatsController::class)->middleware('require.pat.ability:read,invitations:read');

    // Admin moderation endpoints (Filament is primary admin UI; these endpoints support programmatic admin tools)
    Route::middleware('admin')->prefix('admin')->group(function (): void {
        Route::post('/users/{user}/ban', BanUserController::class);
        Route::post('/users/{user}/unban', UnbanUserController::class);
    });

    // New pet routes
    Route::get('/my-pets', ListMyPetsController::class)->middleware('require.pat.ability:read,pets:read');
    Route::get('/my-pets/sections', ListMyPetsSectionsController::class)->middleware('require.pat.ability:read,pets:read');
    Route::get('/habits', ListHabitsController::class)->middleware('require.pat.ability:read,habits:read');
    Route::post('/habits', StoreHabitController::class)->middleware(['idempotent', 'require.pat.ability:create,habits:write', $minuteThrottle(10)]);
    Route::get('/habits/{habit}', ShowHabitController::class)->middleware('require.pat.ability:read,habits:read');
    Route::put('/habits/{habit}', UpdateHabitController::class)->middleware(['idempotent', 'require.pat.ability:update,habits:write']);
    Route::delete('/habits/{habit}', DeleteHabitController::class)->middleware(['idempotent', 'require.pat.ability:delete,habits:write']);
    Route::post('/habits/{habit}/archive', ArchiveHabitController::class)->middleware(['idempotent', 'require.pat.ability:update,habits:write']);
    Route::post('/habits/{habit}/restore', RestoreHabitController::class)->middleware(['idempotent', 'require.pat.ability:update,habits:write']);
    Route::get('/habits/{habit}/heatmap', GetHabitHeatmapController::class)->middleware('require.pat.ability:read,habits:read');
    Route::get('/habits/{habit}/pet-summary', GetHabitPetSummaryController::class)->middleware('require.pat.ability:read,habits:read');
    Route::get('/habits/{habit}/entries/{date}', GetHabitDayEntriesController::class)->middleware('require.pat.ability:read,habits:read');
    Route::put('/habits/{habit}/entries/{date}', UpsertHabitDayEntriesController::class)->middleware(['idempotent', 'require.pat.ability:update,habits:write', $minuteThrottle(20)]);
    Route::post('/pets', StorePetController::class)->middleware(['idempotent', 'require.pat.ability:create,pet:write', $minuteThrottle(10)]);
    Route::post('/litters', StoreLitterController::class)->middleware(['idempotent', 'require.pat.ability:create,pet:write', $minuteThrottle(10)]);
    Route::get('/litters/{litter}', ShowLitterController::class)->middleware('require.pat.ability:read,pets:read');
    Route::put('/litters/{litter}', UpdateLitterController::class)->middleware(['idempotent', 'require.pat.ability:update,pet:write', $minuteThrottle(10)]);
    Route::delete('/litters/{litter}/members/{pet}', RemoveLitterMemberController::class)->middleware(['idempotent', 'require.pat.ability:update,pet:write', $minuteThrottle(10)]);
    Route::post('/litters/{litter}/split-up', SplitUpLitterController::class)->middleware(['idempotent', 'require.pat.ability:delete,pet:write', $minuteThrottle(10)]);
    Route::put('/pets/{pet}', UpdatePetController::class)->middleware(['idempotent', 'require.pat.ability:update,pet:write']);
    Route::delete('/pets/{pet}', DeletePetController::class)->middleware(['idempotent', 'require.pat.ability:delete,pet:write'])->name('pets.destroy');
    // Define delete alias with DELETE method so POST to this path returns 405 instead of 404 (for REST semantics tests)
    Route::delete('/pets/{pet}/delete', DeletePetController::class)->middleware(['idempotent', 'require.pat.ability:delete,pet:write'])->name('pets.destroy.alias');
    Route::put('/pets/{pet}/status', UpdatePetStatusController::class)->middleware(['idempotent', 'require.pat.ability:update,pet:write'])->name('pets.updateStatus');

    // Pet relationship management
    Route::get('/pets/{pet}/sharing', ShowPetSharingController::class)->middleware('require.pat.ability:read,sharing:read');
    Route::post('/pets/{pet}/leave', LeavePetController::class)->middleware(['idempotent', 'require.pat.ability:delete,sharing:write']);
    Route::get('/pets/{pet}/relationship-suggestions', ListPetRelationshipSuggestionsController::class)->middleware('require.pat.ability:read,sharing:read');
    Route::post('/pets/{pet}/users', StorePetUserRelationshipController::class)->middleware(['idempotent', 'require.pat.ability:create,sharing:write', $minuteThrottle(10)]);
    Route::put('/pets/{pet}/users/{user}', UpdatePetUserRelationshipController::class)->middleware(['idempotent', 'require.pat.ability:update,sharing:write']);
    Route::delete('/pets/{pet}/users/{user}', RemovePetUserController::class)->middleware(['idempotent', 'require.pat.ability:delete,sharing:write']);

    // Resource invitations (authenticated management + consume)
    Route::post('/pets/{pet}/invitations', StorePetResourceInvitationController::class)->middleware(['idempotent', 'require.pat.ability:create,sharing:write', $minuteThrottle(10)]);
    Route::get('/pets/{pet}/invitations', ListPetResourceInvitationsController::class)->middleware('require.pat.ability:read,sharing:read');
    Route::delete('/pets/{pet}/invitations/{invitation}', RevokePetResourceInvitationController::class)->middleware(['idempotent', 'require.pat.ability:delete,sharing:write']);
    Route::post('/mcp/resource-invitations/preview', McpPreviewPetInvitationController::class)
        ->middleware('require.pat.ability:read,sharing:read');
    Route::post('/mcp/resource-invitations/accept', McpAcceptPetInvitationController::class)
        ->middleware(['idempotent', 'require.pat.ability:create,sharing:write', 'throttle:resource-invitation-consume']);
    Route::post('/mcp/resource-invitations/decline', McpDeclinePetInvitationController::class)
        ->middleware(['idempotent', 'require.pat.ability:update,sharing:write', 'throttle:resource-invitation-consume']);
    Route::post('/resource-invitations/{token}/accept', AcceptResourceInvitationController::class)
        ->middleware(['idempotent', 'require.pat.ability:create,sharing:write', 'throttle:resource-invitation-consume'])
        ->where('token', '[A-Za-z0-9]{64}');
    Route::post('/resource-invitations/{token}/decline', DeclineResourceInvitationController::class)
        ->middleware(['idempotent', 'require.pat.ability:update,sharing:write', 'throttle:resource-invitation-consume'])
        ->where('token', '[A-Za-z0-9]{64}');

    // Groups
    Route::get('/groups', ListGroupsController::class)->middleware('require.pat.ability:read,groups:read');
    Route::post('/groups', StoreGroupController::class)->middleware(['idempotent', 'require.pat.ability:create,groups:write', $minuteThrottle(10)]);
    Route::get('/groups/{group}', ShowGroupController::class)->middleware('require.pat.ability:read,groups:read');
    Route::put('/groups/{group}', UpdateGroupController::class)->middleware(['idempotent', 'require.pat.ability:update,groups:write']);
    Route::delete('/groups/{group}', DeleteGroupController::class)->middleware(['idempotent', 'require.pat.ability:delete,groups:write']);
    Route::get('/groups/{group}/members', ListGroupMembersController::class)->middleware('require.pat.ability:read,groups:read');
    Route::get('/groups/{group}/member-suggestions', ListGroupMemberSuggestionsController::class)->middleware('require.pat.ability:read,groups:read');
    Route::post('/groups/{group}/members', StoreGroupMemberController::class)->middleware(['idempotent', 'require.pat.ability:create,groups:write', $minuteThrottle(10)]);
    Route::put('/groups/{group}/members/{user}', UpdateGroupMemberController::class)->middleware(['idempotent', 'require.pat.ability:update,groups:write', $minuteThrottle(10)]);
    Route::delete('/groups/{group}/members/{user}', RemoveGroupMemberController::class)->middleware(['idempotent', 'require.pat.ability:delete,groups:write', $minuteThrottle(10)]);
    Route::post('/groups/{group}/leave', LeaveGroupController::class)->middleware(['idempotent', 'require.pat.ability:delete,groups:write', $minuteThrottle(10)]);
    Route::get('/groups/{group}/pets', ListGroupPetsController::class)->middleware('require.pat.ability:read,groups:read');
    Route::post('/groups/{group}/pets', AddGroupPetsController::class)->middleware(['idempotent', 'require.pat.ability:create,groups:write', $minuteThrottle(10)]);
    Route::post('/groups/{group}/pets/{pet}', AddGroupPetController::class)->middleware(['idempotent', 'require.pat.ability:create,groups:write']);
    Route::delete('/groups/{group}/pets/{pet}', RemoveGroupPetController::class)->middleware(['idempotent', 'require.pat.ability:delete,groups:write']);
    Route::post('/groups/{group}/invitations', StoreGroupResourceInvitationController::class)->middleware(['idempotent', 'require.pat.ability:create,groups:write', $minuteThrottle(10)]);
    Route::get('/groups/{group}/invitations', ListGroupResourceInvitationsController::class)->middleware('require.pat.ability:read,groups:read');
    Route::delete('/groups/{group}/invitations/{invitation}', RevokeGroupResourceInvitationController::class)->middleware(['idempotent', 'require.pat.ability:delete,groups:write']);
    Route::post('/mcp/group-invitations/preview', McpPreviewGroupInvitationController::class)
        ->middleware('require.pat.ability:read,groups:read');
    Route::post('/mcp/group-invitations/accept', McpAcceptGroupInvitationController::class)
        ->middleware(['idempotent', 'require.pat.ability:create,groups:write', 'throttle:resource-invitation-consume']);
    Route::post('/mcp/group-invitations/decline', McpDeclineGroupInvitationController::class)
        ->middleware(['idempotent', 'require.pat.ability:update,groups:write', 'throttle:resource-invitation-consume']);

    // Finances. A Ledger is the sole authorization boundary.
    Route::get('/currencies', [LedgerController::class, 'currencies'])->middleware('require.pat.ability:read,finance:read');
    Route::get('/ledgers', [LedgerController::class, 'index'])->middleware('require.pat.ability:read,finance:read');
    Route::post('/ledgers', [LedgerController::class, 'store'])->middleware(['idempotent', 'require.pat.ability:create,finance:write', $minuteThrottle(10)]);
    Route::get('/ledgers/{ledger}', [LedgerController::class, 'show'])->middleware('require.pat.ability:read,finance:read');
    Route::put('/ledgers/{ledger}', [LedgerController::class, 'update'])->middleware(['idempotent', 'require.pat.ability:update,finance:write']);
    Route::post('/ledgers/{ledger}/archive', [LedgerController::class, 'archive'])->middleware(['idempotent', 'require.pat.ability:update,finance:write']);
    Route::post('/ledgers/{ledger}/restore', [LedgerController::class, 'restore'])->middleware(['idempotent', 'require.pat.ability:update,finance:write']);
    Route::delete('/ledgers/{ledger}', [LedgerController::class, 'destroy'])->middleware(['idempotent', 'require.pat.ability:delete,finance:write']);
    Route::get('/ledgers/{ledger}/members', [LedgerController::class, 'members'])->middleware('require.pat.ability:read,finance:read');
    Route::get('/ledgers/{ledger}/member-suggestions', ListLedgerMemberSuggestionsController::class)->middleware('require.pat.ability:read,finance:read');
    Route::post('/ledgers/{ledger}/members', StoreLedgerMemberController::class)->middleware(['idempotent', 'require.pat.ability:create,finance:write', $minuteThrottle(10)]);
    Route::post('/ledgers/{ledger}/invitations', [LedgerInvitationController::class, 'store'])->middleware(['idempotent', 'require.pat.ability:create,finance:write', $minuteThrottle(10)]);
    Route::get('/ledgers/{ledger}/invitations', [LedgerInvitationController::class, 'index'])->middleware('require.pat.ability:read,finance:read');
    Route::delete('/ledgers/{ledger}/invitations/{invitation}', [LedgerInvitationController::class, 'destroy'])->middleware(['idempotent', 'require.pat.ability:delete,finance:write']);
    Route::delete('/ledgers/{ledger}/members/{user}', [LedgerController::class, 'removeMember'])->middleware(['idempotent', 'require.pat.ability:delete,finance:write']);
    Route::post('/ledgers/{ledger}/leave', [LedgerController::class, 'leave'])->middleware(['idempotent', 'require.pat.ability:delete,finance:write']);
    Route::get('/ledgers/{ledger}/pets', [LedgerController::class, 'pets'])->middleware('require.pat.ability:read,finance:read');
    Route::post('/ledgers/{ledger}/pets/{pet}', [LedgerController::class, 'addPet'])->middleware(['idempotent', 'require.pat.ability:create,finance:write']);
    Route::delete('/ledgers/{ledger}/pets/{pet}', [LedgerController::class, 'removePet'])->middleware(['idempotent', 'require.pat.ability:delete,finance:write']);
    Route::post('/ledgers/{ledger}/group-link', [LedgerController::class, 'linkGroup'])->middleware(['idempotent', 'require.pat.ability:update,finance:write']);
    Route::delete('/ledgers/{ledger}/group-link', [LedgerController::class, 'unlinkGroup'])->middleware(['idempotent', 'require.pat.ability:update,finance:write']);
    Route::get('/ledgers/{ledger}/dashboard', [LedgerController::class, 'dashboard'])->middleware('require.pat.ability:read,finance:read');
    Route::get('/ledgers/{ledger}/accounts', [LedgerConfigurationController::class, 'accounts'])->middleware('require.pat.ability:read,finance:read');
    Route::post('/ledgers/{ledger}/accounts', [LedgerConfigurationController::class, 'storeAccount'])->middleware(['idempotent', 'require.pat.ability:create,finance:write']);
    Route::put('/ledgers/{ledger}/accounts/{account}', [LedgerConfigurationController::class, 'updateAccount'])->middleware(['idempotent', 'require.pat.ability:update,finance:write']);
    Route::post('/ledgers/{ledger}/accounts/{account}/archive', [LedgerConfigurationController::class, 'archiveAccount'])->middleware(['idempotent', 'require.pat.ability:update,finance:write']);
    Route::get('/ledgers/{ledger}/categories', [LedgerConfigurationController::class, 'categories'])->middleware('require.pat.ability:read,finance:read');
    Route::post('/ledgers/{ledger}/categories', [LedgerConfigurationController::class, 'storeCategory'])->middleware(['idempotent', 'require.pat.ability:create,finance:write']);
    Route::put('/ledgers/{ledger}/categories/{category}', [LedgerConfigurationController::class, 'updateCategory'])->middleware(['idempotent', 'require.pat.ability:update,finance:write']);
    Route::post('/ledgers/{ledger}/categories/{category}/archive', [LedgerConfigurationController::class, 'archiveCategory'])->middleware(['idempotent', 'require.pat.ability:update,finance:write']);
    Route::get('/ledgers/{ledger}/transactions', [LedgerTransactionController::class, 'index'])->middleware('require.pat.ability:read,finance:read');
    Route::post('/ledgers/{ledger}/transactions', [LedgerTransactionController::class, 'store'])->middleware(['idempotent', 'require.pat.ability:create,finance:write', $minuteThrottle(20)]);
    Route::get('/ledgers/{ledger}/transactions/{transaction}', [LedgerTransactionController::class, 'show'])->middleware('require.pat.ability:read,finance:read');
    Route::put('/ledgers/{ledger}/transactions/{transaction}', [LedgerTransactionController::class, 'update'])->middleware(['idempotent', 'require.pat.ability:update,finance:write']);
    Route::delete('/ledgers/{ledger}/transactions/{transaction}', [LedgerTransactionController::class, 'destroy'])->middleware(['idempotent', 'require.pat.ability:delete,finance:write']);
    Route::post('/ledgers/{ledger}/transactions/{transaction}/receipt', [LedgerTransactionController::class, 'storeReceipt'])->middleware(['idempotent', 'require.pat.ability:update,finance:write', $minuteThrottle(10)]);
    Route::delete('/ledgers/{ledger}/transactions/{transaction}/receipt', [LedgerTransactionController::class, 'deleteReceipt'])->middleware(['idempotent', 'require.pat.ability:delete,finance:write']);
    Route::get('/ledgers/{ledger}/transactions/{transaction}/receipt', [LedgerTransactionController::class, 'receipt'])->middleware('require.pat.ability:read,finance:read');
    Route::get('/pets/{pet}/finance-transactions', PetFinanceController::class)->middleware('require.pat.ability:read,finance:read');
    Route::post('/mcp/ledger-invitations/preview', McpPreviewLedgerInvitationController::class)
        ->middleware('require.pat.ability:read,finance:read');
    Route::post('/mcp/ledger-invitations/accept', McpAcceptLedgerInvitationController::class)
        ->middleware(['idempotent', 'require.pat.ability:create,finance:write', 'throttle:resource-invitation-consume']);
    Route::post('/mcp/ledger-invitations/decline', McpDeclineLedgerInvitationController::class)
        ->middleware(['idempotent', 'require.pat.ability:update,finance:write', 'throttle:resource-invitation-consume']);

    // Category routes
    Route::get('/categories', ListCategoriesController::class)->middleware('require.pat.ability:read,pets:read');
    Route::post('/categories', StoreCategoryController::class)->middleware(['idempotent', 'require.pat.ability:create,pet:write']);

    // City routes
    Route::get('/cities', ListCitiesController::class)->middleware('require.pat.ability:read,helpers:read');
    Route::post('/cities', StoreCityController::class)->middleware(['idempotent', 'require.pat.ability:create,helpers:write']);

    // New pet photo routes
    Route::post('/pets/{pet}/photos', StorePetPhotoController::class)->middleware(['idempotent', 'require.pat.ability:update,pet:write', $minuteThrottle(10)]);
    Route::delete('/pets/{pet}/photos/{photo}', DeletePetPhotoController::class)->middleware(['idempotent', 'require.pat.ability:delete,pet:write']);
    Route::post('/pets/{pet}/photos/{photo}/set-primary', SetPrimaryPetPhotoController::class)->middleware(['idempotent', 'require.pat.ability:update,pet:write']);
    Route::post('/placement-requests', StorePlacementRequestController::class)->middleware(['idempotent', 'require.pat.ability:create,placement:write', $minuteThrottle(5)]);
    Route::get('/placement-requests/{placementRequest}/me', GetPlacementRequestViewerContextController::class)->middleware('require.pat.ability:read,placement:read');
    Route::delete('/placement-requests/{placementRequest}', DeletePlacementRequestController::class)->middleware(['idempotent', 'require.pat.ability:delete,placement:write']);
    Route::post('/placement-requests/{placementRequest}/confirm', ConfirmPlacementRequestController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write']);
    Route::post('/placement-requests/{placementRequest}/reject', RejectPlacementRequestController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write']);
    Route::post('/placement-requests/{placementRequest}/finalize', FinalizePlacementRequestController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write']);

    // Placement Request Responses
    Route::get('/placement-requests/{placementRequest}/responses', ListPlacementRequestResponsesController::class)->middleware('require.pat.ability:read,placement:read');
    Route::post('/placement-requests/{placementRequest}/responses', StorePlacementRequestResponseController::class)->middleware(['idempotent', 'require.pat.ability:create,placement:write', $minuteThrottle(10)]);
    Route::post('/placement-responses/{id}/accept', AcceptPlacementRequestResponseController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write']);
    Route::post('/placement-responses/{id}/reject', RejectPlacementRequestResponseController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write']);
    Route::post('/placement-responses/{id}/cancel', CancelPlacementRequestResponseController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write']);

    // Public Q&A moderation. Answering is what publishes a question, so all of
    // these are gated on PlacementQuestionPolicy, i.e. canManagePlacements().
    Route::post('/placement-questions/{placementQuestion}/answer', AnswerPlacementQuestionController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write', $minuteThrottle(20)]);
    Route::post('/placement-questions/{placementQuestion}/approve', ApprovePlacementQuestionController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write', $minuteThrottle(20)]);
    Route::post('/placement-questions/{placementQuestion}/hide', HidePlacementQuestionController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write', $minuteThrottle(20)]);
    Route::post('/placement-questions/{placementQuestion}/unhide', UnhidePlacementQuestionController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write', $minuteThrottle(20)]);

    // Helper profiles
    Route::get('/helper-profiles', ListHelperProfilesController::class)->middleware('require.pat.ability:read,helpers:read');
    Route::post('/helper-profiles', StoreHelperProfileController::class)->middleware(['idempotent', 'require.pat.ability:create,helpers:write', $minuteThrottle(5)]);
    Route::get('/helper-profiles/{helperProfile}', ShowHelperProfileController::class)->middleware('require.pat.ability:read,helpers:read');
    Route::put('/helper-profiles/{helperProfile}', UpdateHelperProfileController::class)->middleware(['idempotent', 'require.pat.ability:update,helpers:write']);
    Route::patch('/helper-profiles/{helperProfile}', UpdateHelperProfileController::class)->middleware(['idempotent', 'require.pat.ability:update,helpers:write']);
    Route::post('/helper-profiles/{helperProfile}', UpdateHelperProfileController::class)->middleware(['idempotent', 'require.pat.ability:update,helpers:write']);
    Route::delete('/helper-profiles/{helperProfile}', DeleteHelperProfileController::class)->middleware(['idempotent', 'require.pat.ability:delete,helpers:write']);
    Route::post('/helper-profiles/{helperProfile}/archive', ArchiveHelperProfileController::class)->middleware(['idempotent', 'require.pat.ability:update,helpers:write']);
    Route::post('/helper-profiles/{helperProfile}/restore', RestoreHelperProfileController::class)->middleware(['idempotent', 'require.pat.ability:update,helpers:write']);
    Route::delete('/helper-profiles/{helperProfile}/photos/{photo}', DeleteHelperProfilePhotoController::class)->middleware(['idempotent', 'require.pat.ability:delete,helpers:write']);
    Route::post('/helper-profiles/{helperProfile}/photos/{photo}/set-primary', SetPrimaryHelperProfilePhotoController::class)->middleware(['idempotent', 'require.pat.ability:update,helpers:write']);

    // Pet health data write routes (read routes are public with optional.auth)
    Route::post('/pets/{pet}/weights', StoreWeightController::class)->middleware(['idempotent', 'require.pat.ability:create,health:write', $minuteThrottle(15)]);
    Route::put('/pets/{pet}/weights/{weight}', UpdateWeightController::class)->middleware(['idempotent', 'require.pat.ability:update,health:write'])->whereNumber('weight');
    Route::delete('/pets/{pet}/weights/{weight}', DeleteWeightController::class)->middleware(['idempotent', 'require.pat.ability:delete,health:write'])->whereNumber('weight');

    // Medical Records (write only - read is public)
    Route::post('/pets/{pet}/medical-records', StoreMedicalRecordController::class)->middleware(['idempotent', 'require.pat.ability:create,health:write', $minuteThrottle(15)]);
    Route::put('/pets/{pet}/medical-records/{record}', UpdateMedicalRecordController::class)->middleware(['idempotent', 'require.pat.ability:update,health:write'])->whereNumber('record');
    Route::delete('/pets/{pet}/medical-records/{record}', DeleteMedicalRecordController::class)->middleware(['idempotent', 'require.pat.ability:delete,health:write'])->whereNumber('record');
    Route::post('/pets/{pet}/medical-records/{record}/photos', StoreMedicalRecordPhotoController::class)->middleware(['idempotent', 'require.pat.ability:update,health:write', $minuteThrottle(10)])->whereNumber('record');
    Route::delete('/pets/{pet}/medical-records/{record}/photos/{photo}', DeleteMedicalRecordPhotoController::class)->middleware(['idempotent', 'require.pat.ability:delete,health:write'])->whereNumber(['record', 'photo']);

    // Vaccinations (write only - read is public)
    Route::post('/pets/{pet}/vaccinations', StoreVaccinationRecordController::class)->middleware(['idempotent', 'require.pat.ability:create,health:write', $minuteThrottle(15)]);
    Route::put('/pets/{pet}/vaccinations/{record}', UpdateVaccinationRecordController::class)->middleware(['idempotent', 'require.pat.ability:update,health:write'])->whereNumber('record');
    Route::delete('/pets/{pet}/vaccinations/{record}', DeleteVaccinationRecordController::class)->middleware(['idempotent', 'require.pat.ability:delete,health:write'])->whereNumber('record');
    Route::post('/pets/{pet}/vaccinations/{record}/reactivate', ReactivateVaccinationRecordController::class)->middleware(['idempotent', 'require.pat.ability:update,health:write', $minuteThrottle(15)])->whereNumber('record');
    Route::post('/pets/{pet}/vaccinations/{record}/renew', RenewVaccinationRecordController::class)->middleware(['idempotent', 'require.pat.ability:create,health:write'])->whereNumber('record');
    Route::post('/pets/{pet}/vaccinations/{record}/photo', StoreVaccinationRecordPhotoController::class)->middleware(['idempotent', 'require.pat.ability:update,health:write', $minuteThrottle(10)])->whereNumber('record');
    Route::delete('/pets/{pet}/vaccinations/{record}/photo', DeleteVaccinationRecordPhotoController::class)->middleware(['idempotent', 'require.pat.ability:delete,health:write'])->whereNumber('record');

    // Microchip writes; visibility-aware reads remain below the authenticated group.
    Route::post('/pets/{pet}/microchips', StorePetMicrochipController::class)->middleware(['idempotent', 'require.pat.ability:create,microchips:write', $minuteThrottle(10)]);
    Route::put('/pets/{pet}/microchips/{microchip}', UpdatePetMicrochipController::class)->middleware(['idempotent', 'require.pat.ability:update,microchips:write'])->whereNumber('microchip');
    Route::delete('/pets/{pet}/microchips/{microchip}', DeletePetMicrochipController::class)->middleware(['idempotent', 'require.pat.ability:delete,microchips:write'])->whereNumber('microchip');

    Route::delete('/transfer-requests/{transferRequest}', CancelTransferRequestController::class)->middleware(['idempotent', 'require.pat.ability:delete,placement:write']);
    Route::post('/transfer-requests/{transferRequest}/confirm', ConfirmTransferRequestController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write']);
    Route::post('/transfer-requests/{transferRequest}/reject', RejectTransferRequestController::class)->middleware(['idempotent', 'require.pat.ability:update,placement:write']);

    // Owner-only: view responder's helper profile for a transfer request
    Route::get('/transfer-requests/{transferRequest}/responder-profile', GetResponderProfileController::class)->middleware('require.pat.ability:read,placement:read');

    // TODO: Rehoming flow removed. These routes need to be reimplemented:
    // - Transfer handover lifecycle (schedule meeting, confirm, complete handover)
    // - Foster assignment lifecycle (complete, cancel, extend fostering)
    // - Foster return handover lifecycle (return pet from foster)
    // Route::post('/reviews', [ReviewController::class, 'store']);

    // Messaging Routes (prefix: /msg)
    Route::prefix('msg')->group(function () use ($minuteThrottle): void {
        // Chats
        Route::get('/chats', ListChatsController::class)->middleware('require.pat.ability:read,messages:read');
        Route::post('/chats', StoreChatController::class)->middleware(['idempotent', 'require.pat.ability:create,messages:write', $minuteThrottle(10)]);
        Route::get('/chats/{chat}', ShowChatController::class)->middleware('require.pat.ability:read,messages:read');
        Route::delete('/chats/{chat}', DeleteChatController::class)->middleware(['idempotent', 'require.pat.ability:delete,messages:write']);
        Route::post('/chats/{chat}/read', MarkChatReadController::class)->middleware(['idempotent', 'require.pat.ability:update,messages:write']);

        // Messages
        Route::get('/chats/{chat}/messages', ListMessagesController::class)->middleware('require.pat.ability:read,messages:read');
        Route::post('/chats/{chat}/messages', StoreMessageController::class)->middleware(['idempotent', 'require.pat.ability:create,messages:write', 'throttle:messages-create']);
        Route::delete('/messages/{message}', DeleteMessageController::class)->middleware(['idempotent', 'require.pat.ability:delete,messages:write']);

        // Unread count for nav badge
        Route::get('/unread-count', GetUnreadChatsCountController::class)->middleware('require.pat.ability:read,messages:read');
    });
});

// New pet routes (public)
Route::get('/pets/placement-requests', ListPetsWithPlacementRequestsController::class)
    ->middleware(['optional.auth', 'require.pat.ability:read,placement:read', 'throttle:public-api']);
Route::get('/helpers', ListPublicHelperProfilesController::class)
    ->middleware(['optional.auth', 'require.pat.ability:read,helpers:read', 'throttle:public-api']);
Route::get('/helpers/{helperProfile}', ShowPublicHelperProfileController::class)
    ->middleware(['optional.auth', 'require.pat.ability:read,helpers:read', 'throttle:public-api'])
    ->whereNumber('helperProfile');

// Placement request detail (public with optional auth for role-shaping)
Route::get('/placement-cities', ListPlacementCitiesController::class)
    ->middleware(['optional.auth', 'require.pat.ability:read,placement:read', 'throttle:public-api']);
Route::get('/placement-cities/{country}/{city}', ShowPlacementCityController::class)
    ->middleware(['optional.auth', 'require.pat.ability:read,placement:read', 'throttle:public-api'])
    ->where(['country' => City::COUNTRY_SEGMENT_PATTERN, 'city' => City::SLUG_PATTERN]);
Route::get('/placement-requests/{placementRequest}', ShowPlacementRequestController::class)
    ->middleware(['optional.auth', 'require.pat.ability:read,placement:read', 'throttle:public-api'])
    ->whereNumber('placementRequest');

// Public Q&A. Anyone may read the published pairs and anyone may ask; nothing
// asked here is public until someone entitled to act on the listing answers or
// approves it. Altcha guards the write inside StorePlacementQuestionRequest.
Route::get('/placement-requests/{placementRequest}/questions', ListPlacementQuestionsController::class)
    ->middleware(['optional.auth', 'require.pat.ability:read,placement:read', 'throttle:public-api'])
    ->whereNumber('placementRequest');
Route::post('/placement-requests/{placementRequest}/questions', StorePlacementQuestionController::class)
    ->middleware(['optional.auth', 'require.pat.ability:create,placement:write', 'throttle:public-api', $minuteThrottle(3)])
    ->whereNumber('placementRequest');
// Only ever translates an already published pair, so the work this can ask for
// is bounded by how much a rescue has actually answered.
Route::post('/placement-questions/{placementQuestion}/translate', TranslatePlacementQuestionController::class)
    ->middleware(['optional.auth', 'require.pat.ability:read,placement:read', 'throttle:public-api', $minuteThrottle(5)])
    ->whereNumber('placementQuestion');
// Country reference data: ISO codes, localized names and dialling prefixes.
// Public because the quick-response sheet needs a phone prefix picker before
// anyone signs in, and there is nothing user-specific in the payload.
Route::get('/countries', ListCountriesController::class)
    ->middleware(['optional.auth', 'require.pat.ability:read,helpers:read', 'throttle:public-api']);
Route::get('/pets/featured', ListFeaturedPetsController::class)
    ->middleware('throttle:public-api');
Route::get('/resource-invitations/{token}', ShowResourceInvitationController::class)
    ->middleware(['optional.auth', 'require.pat.ability:read,sharing:read', 'throttle:public-api'])
    ->where('token', '[A-Za-z0-9]{64}');
Route::get('/pets/{pet}', ShowPetController::class)->middleware(['optional.auth', 'require.pat.ability:read,pets:read', 'throttle:public-api'])->whereNumber('pet');
Route::get('/pets/{pet}/view', ShowPublicPetController::class)->middleware(['optional.auth', 'require.pat.ability:read,pets:read', 'throttle:public-api'])->whereNumber('pet');
Route::get('/pet-types', ListPetTypesController::class)
    ->middleware('throttle:public-api');

// Pet health data routes (public read, auth required for write)
Route::get('/pets/{pet}/weights', ListWeightHistoryController::class)->middleware(['optional.auth', 'require.pat.ability:read,health:read', 'throttle:public-api'])->whereNumber('pet');
Route::get('/pets/{pet}/weights/{weight}', ShowWeightController::class)->middleware(['optional.auth', 'require.pat.ability:read,health:read', 'throttle:public-api'])->whereNumber(['pet', 'weight']);
Route::get('/pets/{pet}/medical-records', ListMedicalRecordsController::class)->middleware(['optional.auth', 'require.pat.ability:read,health:read', 'throttle:public-api'])->whereNumber('pet');
Route::get('/pets/{pet}/medical-records/{record}', ShowMedicalRecordController::class)->middleware(['optional.auth', 'require.pat.ability:read,health:read', 'throttle:public-api'])->whereNumber(['pet', 'record']);
Route::get('/pets/{pet}/vaccinations', ListVaccinationRecordsController::class)->middleware(['optional.auth', 'require.pat.ability:read,health:read', 'throttle:public-api'])->whereNumber('pet');
Route::get('/pets/{pet}/vaccinations/{record}', ShowVaccinationRecordController::class)->middleware(['optional.auth', 'require.pat.ability:read,health:read', 'throttle:public-api'])->whereNumber(['pet', 'record']);
Route::get('/pets/{pet}/microchips', ListPetMicrochipsController::class)->middleware(['optional.auth', 'require.pat.ability:read,microchips:read', 'throttle:public-api'])->whereNumber('pet');
Route::get('/pets/{pet}/microchips/{microchip}', ShowPetMicrochipController::class)->middleware(['optional.auth', 'require.pat.ability:read,microchips:read', 'throttle:public-api'])->whereNumber(['pet', 'microchip']);
