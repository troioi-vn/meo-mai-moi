<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\PetRelationshipType;
use App\Notifications\CustomPasswordReset;
use App\Notifications\VerifyEmail;
use Database\Factories\UserFactory;
use Filament\Models\Contracts\FilamentUser;
use Filament\Panel;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\DB;
use Laravel\Fortify\TwoFactorAuthenticatable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable implements FilamentUser, HasMedia, MustVerifyEmail
{
    use HasApiTokens;

    /** @use HasFactory<UserFactory> */
    use HasFactory;

    use HasRoles;
    use InteractsWithMedia;
    use Notifiable;
    use TwoFactorAuthenticatable;

    /**
     * All that other people see of an account. Use with `setVisible()`: selecting
     * columns alone still serializes the appended avatar and `has_password`.
     *
     * @var list<string>
     */
    public const IDENTITY_FIELDS = ['id', 'name'];

    /**
     * What a rescue sees of an applicant's account.
     *
     * @var list<string>
     */
    public const APPLICANT_FIELDS = ['id', 'name', 'email'];

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'locale',
        'google_id',
        'google_token',
        'google_refresh_token',
        'is_banned',
        'banned_at',
        'ban_reason',
        'telegram_chat_id',
        'telegram_user_id',
        'telegram_username',
        'telegram_first_name',
        'telegram_last_name',
        'telegram_photo_url',
        'telegram_link_token',
        'telegram_link_token_issued_at_ms',
        'telegram_link_token_expires_at',
        'telegram_last_authenticated_at',
    ];

    /**
     * The accessors to append to the model's array form.
     *
     * @var list<string>
     */
    protected $appends = [
        'avatar_url',
        'avatar',
        'has_password',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        // Raw library rows, loaded by the avatar fields.
        'media',
        'password',
        'remember_token',
        'telegram_link_token_issued_at_ms',
        'two_factor_recovery_codes',
        'two_factor_secret',
        'two_factor_confirmed_at',
        'google_token',
        'google_refresh_token',
        'google_email',
        'telegram_link_token',
    ];

    /**
     * @return HasMany<McpAgentClient, $this>
     */
    public function mcpAgentClients(): HasMany
    {
        return $this->hasMany(McpAgentClient::class);
    }

    /**
     * @return HasMany<HelperProfile, $this>
     */
    public function helperProfiles(): HasMany
    {
        return $this->hasMany(HelperProfile::class);
    }

    /**
     * @return HasMany<Review, $this>
     */
    public function reviewsGiven(): HasMany
    {
        return $this->hasMany(Review::class, 'reviewer_id');
    }

    /**
     * @return HasMany<Review, $this>
     */
    public function reviewsBeingReviewed(): HasMany
    {
        return $this->hasMany(Review::class, 'reviewed_user_id');
    }

    // Relationship: User owns many pets
    /**
     * @return HasMany<Pet, $this>
     */
    public function pets(): HasMany
    {
        return $this->hasMany(Pet::class, 'created_by');
    }

    /**
     * Get ownership history for this user (via relationships)
     *
     * @return HasMany<PetRelationship, $this>
     */
    public function ownershipHistory(): HasMany
    {
        return $this->hasMany(PetRelationship::class)
            ->where('relationship_type', PetRelationshipType::OWNER->value)
            ->orderBy('start_at', 'desc');
    }

    /**
     * @return HasMany<Notification, $this>
     */
    public function notifications(): HasMany
    {
        return $this->hasMany(Notification::class);
    }

    /**
     * @return HasMany<EmailLog, $this>
     */
    public function emailLogs(): HasMany
    {
        return $this->hasMany(EmailLog::class);
    }

    /**
     * Get pets created by this user
     *
     * @return HasMany<Pet, $this>
     */
    public function createdPets(): HasMany
    {
        return $this->hasMany(Pet::class, 'created_by');
    }

    /**
     * Get all pet relationships for this user
     *
     * @return HasMany<PetRelationship, $this>
     */
    public function petRelationships(): HasMany
    {
        return $this->hasMany(PetRelationship::class);
    }

    /**
     * Get active pet relationships for this user
     *
     * @return HasMany<PetRelationship, $this>
     */
    public function activePetRelationships(): HasMany
    {
        return $this->hasMany(PetRelationship::class)->whereNull('end_at');
    }

    /** @return HasMany<LedgerMembership, $this> */
    public function ledgerMemberships(): HasMany
    {
        return $this->hasMany(LedgerMembership::class);
    }

    /**
     * Get pets this user owns
     *
     * @return BelongsToMany<Pet, $this>
     */
    public function ownedPets(): BelongsToMany
    {
        return $this->belongsToMany(Pet::class, 'pet_relationships')
            ->wherePivot('relationship_type', PetRelationshipType::OWNER->value)
            ->wherePivotNull('end_at')
            ->withPivot(['relationship_type', 'start_at', 'end_at', 'created_by'])
            ->withTimestamps();
    }

    /**
     * Get pets this user fosters
     *
     * @return BelongsToMany<Pet, $this>
     */
    public function fosteredPets(): BelongsToMany
    {
        return $this->belongsToMany(Pet::class, 'pet_relationships')
            ->wherePivot('relationship_type', PetRelationshipType::FOSTER->value)
            ->wherePivotNull('end_at')
            ->withPivot(['relationship_type', 'start_at', 'end_at', 'created_by'])
            ->withTimestamps();
    }

    /**
     * Get pets this user can edit
     *
     * @return BelongsToMany<Pet, $this>
     */
    public function editablePets(): BelongsToMany
    {
        return $this->belongsToMany(Pet::class, 'pet_relationships')
            ->wherePivot('relationship_type', PetRelationshipType::EDITOR->value)
            ->wherePivotNull('end_at')
            ->withPivot(['relationship_type', 'start_at', 'end_at', 'created_by'])
            ->withTimestamps();
    }

    /**
     * Get pets this user can view
     *
     * @return BelongsToMany<Pet, $this>
     */
    public function viewablePets(): BelongsToMany
    {
        return $this->belongsToMany(Pet::class, 'pet_relationships')
            ->wherePivot('relationship_type', PetRelationshipType::VIEWER->value)
            ->wherePivotNull('end_at')
            ->withPivot(['relationship_type', 'start_at', 'end_at', 'created_by'])
            ->withTimestamps();
    }

    /**
     * @return HasMany<NotificationPreference, $this>
     */
    public function notificationPreferences(): HasMany
    {
        return $this->hasMany(NotificationPreference::class);
    }

    /**
     * @return HasMany<OwnerWeightHistory, $this>
     */
    public function ownerWeightHistories(): HasMany
    {
        return $this->hasMany(OwnerWeightHistory::class);
    }

    /**
     * @return HasOne<OwnerWeightHistory, $this>
     */
    public function latestOwnerWeightHistory(): HasOne
    {
        return $this->hasOne(OwnerWeightHistory::class)->latestOfMany('record_date');
    }

    /**
     * @return HasMany<PushSubscription, $this>
     */
    public function pushSubscriptions(): HasMany
    {
        return $this->hasMany(PushSubscription::class);
    }

    public function hasLegacyTelegramGroupChat(): bool
    {
        return $this->telegram_user_id !== null
            && preg_match('/^-[1-9][0-9]*$/D', (string) $this->telegram_chat_id);
    }

    /**
     * Route notifications for the Telegram channel.
     */
    public function routeNotificationForTelegram(): ?string
    {
        $chat = $this->telegram_chat_id;
        $id = (int) $chat;
        if ($id <= 0 || (string) $id !== $chat) {
            return null;
        }

        // A digest may hold a model loaded before a disconnect. Check the
        // destination and all competing claims in the same database snapshot.
        $otherClaim = self::whereKeyNot($this->id)
            ->where(fn ($query) => $query->where('telegram_user_id', $id)->orWhere('telegram_chat_id', $chat));
        $disconnect = DB::table('telegram_disconnects')->where('telegram_user_id', $id);
        $otherPlaceholder = self::whereKeyNot($this->id)
            ->whereRaw('lower(email) = ?', ["telegram_{$id}@telegram.meo-mai-moi.local"]);

        return self::whereKey($this->id)
            ->where('telegram_chat_id', $chat)
            ->whereNotExists($otherClaim)
            ->where(fn ($query) => $query->where('telegram_user_id', $id)
                ->orWhere(fn ($legacy) => $legacy->whereNull('telegram_user_id')
                    ->whereNotExists($disconnect)
                    ->whereNotExists($otherPlaceholder)))
            ->value('telegram_chat_id');
    }

    /**
     * Get the chats this user participates in.
     *
     * @return BelongsToMany<Chat, $this>
     */
    public function chats(): BelongsToMany
    {
        return $this->belongsToMany(Chat::class, 'chat_users')
            ->withPivot(['role', 'joined_at', 'left_at', 'last_read_at'])
            ->withTimestamps();
    }

    /**
     * Get the active chats (not left).
     *
     * @return BelongsToMany<Chat, $this>
     */
    public function activeChats(): BelongsToMany
    {
        return $this->chats()->whereNull('chat_users.left_at');
    }

    /**
     * Get the count of chats with unread messages.
     */
    public function getUnreadChatsCountAttribute(): int
    {
        return Chat::forUser($this)
            ->withUnreadCount($this)
            ->get()
            ->filter(fn ($chat) => $chat->unread_count > 0)
            ->count();
    }

    /**
     * Determine if the user can access the Filament admin panel.
     */
    public function canAccessPanel(Panel $panel): bool
    {
        // Allow access if user has admin or super_admin role
        return $this->hasRole(['admin', 'super_admin']);
    }

    /**
     * Whether this user can start impersonation.
     * Used by stechstudio/filament-impersonate if present.
     */
    public function canImpersonate(): bool
    {
        return $this->hasRole(['admin', 'super_admin']);
    }

    /**
     * Whether this user can be impersonated.
     * Prevent impersonating admins/super_admins.
     */
    public function canBeImpersonated(): bool
    {
        return ! $this->hasRole(['admin', 'super_admin']);
    }

    /**
     * Send the password reset notification.
     * Uses Laravel's native notification system with custom EmailLog integration.
     */
    public function sendPasswordResetNotification($token): void
    {
        if ($this->hasTelegramPlaceholderEmail()) {
            return;
        }
        // Use Laravel's proper notification system
        // This will integrate with your EmailLog system via the CustomPasswordReset notification
        $this->notify(new CustomPasswordReset($token));
    }

    /**
     * Send the email verification notification.
     * Uses our custom notification system for consistent email handling.
     */
    public function sendEmailVerificationNotification(): void
    {
        if (! $this->hasTelegramPlaceholderEmail()) {
            $this->notify(new VerifyEmail);
        }
    }

    public function canSignInWithPassword(): bool
    {
        return $this->has_password && $this->hasVerifiedEmail() && ! $this->hasTelegramPlaceholderEmail();
    }

    public function hasTelegramPlaceholderEmail(): bool
    {
        return is_string($this->email)
            && preg_match('/@telegram\.meo-mai-moi\.local$/i', $this->email) === 1;
    }

    /**
     * Register media collections for this model.
     */
    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('avatar')
            ->singleFile()
            ->withResponsiveImagesIf(! app()->environment('testing'))
            ->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/jpg', 'image/gif']);
    }

    /**
     * Register media conversions for this model.
     */
    public function registerMediaConversions(?Media $media = null): void
    {
        // Skip conversions during testing to avoid parallel test conflicts
        if (app()->environment('testing')) {
            return;
        }

        $this->addMediaConversion('avatar_thumb')
            ->fit(Fit::Crop, 128, 128);

        $this->addMediaConversion('avatar_256')
            ->fit(Fit::Crop, 256, 256);

        $this->addMediaConversion('avatar_webp')
            ->withResponsiveImages()
            ->fit(Fit::Crop, 256, 256)
            ->format('webp');
    }

    /**
     * Get avatar URL attribute - returns URL from MediaLibrary.
     * Falls back to original image if conversion is not ready.
     */
    public function getAvatarUrlAttribute(): ?string
    {
        // Try to get the converted image first
        $convertedUrl = $this->getFirstMediaUrl('avatar', 'avatar_256');

        // If conversion doesn't exist yet, fall back to original
        if (! $convertedUrl) {
            $convertedUrl = $this->getFirstMediaUrl('avatar');
        }

        return $convertedUrl ? $convertedUrl : null;
    }

    /**
     * Get the structured avatar object while preserving avatar_url for existing clients.
     *
     * @return array{id: int, url: string, thumb_url: string|null, medium_url: string|null, webp_url: string|null, srcset: string|null, sources: array<int, array{type: string, srcset: string}>, width: int|null, height: int|null, is_primary: bool, processing: bool}|null
     */
    public function getAvatarAttribute(): ?array
    {
        $media = $this->getFirstMedia('avatar');

        if (! $media) {
            return null;
        }

        return MediaImageSerializer::serialize(
            $media,
            isPrimary: true,
            displayConversion: 'avatar_256',
            thumbConversion: 'avatar_thumb',
            mediumConversion: 'avatar_256',
            webpConversion: 'avatar_webp',
        );
    }

    /**
     * Get has_password attribute - returns true if user has a password set.
     */
    public function getHasPasswordAttribute(): bool
    {
        return ! empty($this->password);
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'is_banned' => 'boolean',
            'banned_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
            'google_token' => 'encrypted',
            'google_refresh_token' => 'encrypted',
            'telegram_link_token_expires_at' => 'datetime',
            'telegram_last_authenticated_at' => 'datetime',
        ];
    }
}
