<?php

declare(strict_types=1);

namespace App\Services;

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

    public function canDisconnect(User $user): bool
    {
        return filled($user->google_id)
            || ($user->has_password && $user->hasVerifiedEmail() && ! $user->hasTelegramPlaceholderEmail());
    }

    public function disconnect(User $user): bool
    {
        return DB::transaction(function () use ($user): bool {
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
