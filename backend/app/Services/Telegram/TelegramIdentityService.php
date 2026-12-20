<?php

declare(strict_types=1);

namespace App\Services\Telegram;

use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

class TelegramIdentityService
{
    /** @param array<string, mixed> $data */
    public function linkTarget(User $target, array $data): User
    {
        $owner = $this->resolveForUpdate($data, linking: true);
        $user = User::lockForUpdate()->findOrFail($target->id);
        if ($owner && ! $owner->is($user)) {
            throw new TelegramIdentityConflict;
        }
        $this->assertCompatible($user, $data['telegram_user_id']);

        return $user;
    }

    /** @param array<string, mixed> $data */
    public function link(User $target, array $data): User
    {
        return DB::transaction(function () use ($target, $data): User {
            $user = $this->linkTarget($target, $data);
            // A sign-in-only proof must not reactivate a revoked legacy chat
            // when the new provider ID would make it routable again.
            if (! isset($data['telegram_chat_id']) && $user->telegram_user_id === null
                && $user->telegram_chat_id !== null && $user->routeNotificationForTelegram() === null) {
                $data['telegram_chat_id'] = null;
            }
            $user->update($this->profile($data) + [
                'telegram_link_token' => null,
                'telegram_link_token_issued_at_ms' => null,
                'telegram_link_token_expires_at' => null,
            ]);

            return $user;
        });
    }

    /**
     * Called inside the sign-in or link transaction. Serialize even first use,
     * where no users row exists to lock yet.
     *
     * @param  array<string, mixed>  $data
     */
    public function resolveForUpdate(array $data, bool $linking = false): ?User
    {
        $id = $data['telegram_user_id'];
        $chat = (string) $id;
        DB::select('select pg_advisory_xact_lock(?)', [$id]);

        $matches = User::where('telegram_user_id', $id)
            ->orWhere('telegram_chat_id', $chat)
            ->orWhereRaw('lower(email) = ?', [$this->placeholder($id)])
            ->orderBy('id')->lockForUpdate()->get();

        // A real provider ID outranks an orphaned address left by an old
        // transfer. Never choose between competing private chat owners.
        $active = $matches->filter(fn (User $user) => (int) $user->telegram_user_id === $id || $user->telegram_chat_id === $chat);
        $owner = $active->first();
        if ($active->count() > 1) {
            throw new TelegramIdentityConflict;
        }
        if ($owner) {
            $this->assertCompatible($owner, $id);
        }

        $cutoff = $this->disconnectedAt($id);
        if ($cutoff !== null) {
            // A leftover private chat cannot authorize sign-in after a disconnect.
            if ($cutoff >= $data['auth_date_ms'] || (! $linking && (int) $owner?->telegram_user_id !== $id)) {
                throw new TelegramIdentityConflict('disconnected');
            }

            return $owner;
        }

        if ($owner?->telegram_user_id !== null || $matches->isEmpty()) {
            return $owner;
        }

        if ($matches->count() > 1) {
            throw new TelegramIdentityConflict;
        }

        if ($owner) {
            return $owner;
        }

        // Only a verified, passwordless Telegram-first orphan can recover
        // through its old address. Other placeholder matches need resolution.
        $legacy = $matches->first();
        $this->assertCompatible($legacy, $id);
        if (! $legacy->hasVerifiedEmail() || $legacy->has_password || filled($legacy->google_id)) {
            throw new TelegramIdentityConflict;
        }

        return $legacy;
    }

    private function assertCompatible(User $user, int $id): void
    {
        // Older Mini App launches saved the group chat as the delivery address.
        // Only a matching provider ID can replace it with the private chat.
        $obsoleteGroup = (int) $user->telegram_user_id === $id
            && preg_match('/^-[1-9][0-9]*$/D', (string) $user->telegram_chat_id);
        if (($user->telegram_user_id !== null && (int) $user->telegram_user_id !== $id)
            || ($user->telegram_chat_id !== null && $user->telegram_chat_id !== (string) $id && ! $obsoleteGroup)) {
            throw new TelegramIdentityConflict;
        }

        // A legacy placeholder-only target can itself belong to a different
        // Telegram identity, even though neither identity column is populated.
        if ($user->telegram_user_id === null && $user->telegram_chat_id === null
            && preg_match('/^telegram_(\d+)@telegram\.meo-mai-moi\.local$/i', $user->email, $parts)
            && (int) $parts[1] !== $id && $this->disconnectedAt((int) $parts[1]) === null) {
            throw new TelegramIdentityConflict;
        }
    }

    public function disconnectedAt(int $id): ?int
    {
        return DB::table('telegram_disconnects')->where('telegram_user_id', $id)->value('disconnected_at_ms');
    }

    public function placeholder(int $id): string
    {
        return "telegram_{$id}@telegram.meo-mai-moi.local";
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function profile(array $data): array
    {
        return Arr::only($data, [
            'telegram_user_id', 'telegram_chat_id', 'telegram_username',
            'telegram_first_name', 'telegram_last_name', 'telegram_photo_url',
        ]) + ['telegram_last_authenticated_at' => now()];
    }

    /**
     * @param  array<string, mixed>  $telegramFrom
     * @return array{
     *   telegram_user_id:int,
     *   telegram_username:?string,
     *   telegram_first_name:?string,
     *   telegram_last_name:?string,
     *   telegram_photo_url:null,
     *   auth_date_ms:int
     * }
     */
    public function dataFromMessageUser(array $telegramFrom): array
    {
        return [
            'telegram_user_id' => (int) $telegramFrom['id'],
            'telegram_username' => $this->nullableString($telegramFrom['username'] ?? null),
            'telegram_first_name' => $this->nullableString($telegramFrom['first_name'] ?? null),
            'telegram_last_name' => $this->nullableString($telegramFrom['last_name'] ?? null),
            'telegram_photo_url' => null,
            'auth_date_ms' => now()->getTimestampMs(),
        ];
    }

    private function nullableString(mixed $value): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $trimmed = trim($value);

        return $trimmed === '' ? null : $trimmed;
    }
}
