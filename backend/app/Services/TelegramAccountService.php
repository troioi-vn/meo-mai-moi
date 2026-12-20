<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\SignInRequest;
use App\Models\User;
use App\Services\Telegram\TelegramIdentityService;
use Illuminate\Support\Facades\DB;

class TelegramAccountService
{
    public function __construct(private readonly TelegramIdentityService $identity) {}

    public function isConnected(User $user): bool
    {
        return filled($user->telegram_user_id)
            || ((int) $user->telegram_chat_id > 0 && $this->identity->disconnectedAt((int) $user->telegram_chat_id) === null);
    }

    public function signInId(User $user): ?int
    {
        $id = (int) ($user->telegram_user_id ?? $user->telegram_chat_id);
        if (! $id && preg_match('/^telegram_(\d+)@telegram\.meo-mai-moi\.local$/i', $user->email, $match)) {
            $id = (int) $match[1];
        }
        if ($id <= 0) {
            return null;
        }
        try {
            $owner = DB::transaction(fn () => $this->identity->resolveForUpdate([
                'telegram_user_id' => $id, 'auth_date_ms' => now()->getTimestampMs(),
            ]));

            return $user->is($owner) ? $id : null;
        } catch (Telegram\TelegramIdentityConflict) {
            return null;
        }
    }

    // A legacy Telegram-only account can sign in through its placeholder.
    // Keep that identity explicit before a new method removes the fallback.
    public function preserveLegacyIdentity(User $user): void
    {
        if ($user->telegram_user_id === null && $user->telegram_chat_id === null && $user->hasTelegramPlaceholderEmail()) {
            $id = $this->signInId($user);
            if ($id !== null) {
                $user->telegram_user_id = $id;
            }
        }
    }

    public function canDisconnect(User $user): bool
    {
        return filled($user->google_id)
            || $user->canSignInWithPassword();
    }

    public function disconnect(User $user): bool
    {
        return DB::transaction(function () use ($user): bool {
            // Match the proof and confirmation transactions: request first, then user.
            $pending = SignInRequest::whereKey($user->id)->where('provider', 'telegram')->lockForUpdate()->first();
            $current = User::lockForUpdate()->findOrFail($user->id);
            $id = $current->telegram_user_id ?? $current->telegram_chat_id;
            if ($id !== null) {
                if (! $this->canDisconnect($current)) {
                    return false;
                }

                DB::table('telegram_disconnects')->updateOrInsert(
                    ['telegram_user_id' => $id],
                    ['disconnected_at_ms' => now()->getTimestampMs()],
                );
            }

            $pending?->delete();
            $current->update([
                'telegram_chat_id' => null,
                'telegram_user_id' => null,
                'telegram_username' => null,
                'telegram_first_name' => null,
                'telegram_last_name' => null,
                'telegram_photo_url' => null,
                'telegram_link_token' => null,
                'telegram_link_token_issued_at_ms' => null,
                'telegram_link_token_expires_at' => null,
                'telegram_last_authenticated_at' => null,
            ]);

            return true;
        });
    }
}
