<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\User;
use App\Services\Telegram\TelegramIdentityConflict;
use App\Services\Telegram\TelegramIdentityService;
use Illuminate\Support\Facades\DB;

class TelegramUserAuthService
{
    public function __construct(private readonly TelegramIdentityService $identity) {}

    /** @param array<string, mixed> $data */
    public function authenticate(array $data, ?User $sessionUser = null): ?User
    {
        return DB::transaction(function () use ($data, $sessionUser): ?User {
            $user = $this->identity->resolveForUpdate($data);
            if ($sessionUser && ! $sessionUser->is($user)) {
                throw new TelegramIdentityConflict;
            }
            $user?->update($this->identity->profile($data));

            return $user;
        });
    }

    /** @param array<string, mixed> $data */
    public function register(array $data, string $locale): User
    {
        return DB::transaction(function () use ($data, $locale): User {
            if ($this->identity->resolveForUpdate($data)) {
                throw new TelegramIdentityConflict;
            }
            $profile = $this->identity->profile($data);
            $user = User::create($profile + [
                'locale' => $locale,
                'name' => $this->buildDisplayName($data),
                'email' => $this->identity->placeholder($data['telegram_user_id']),
                'password' => null,
            ]);
            $user->forceFill(['email_verified_at' => now()])->save();

            return $user;
        });
    }

    /**
     * @param  array{telegram_first_name: ?string, telegram_last_name: ?string, telegram_username: ?string, telegram_user_id: int}  $telegramData
     */
    private function buildDisplayName(array $telegramData): string
    {
        $parts = array_values(array_filter([
            $telegramData['telegram_first_name'],
            $telegramData['telegram_last_name'],
        ]));

        if ($parts !== []) {
            return implode(' ', $parts);
        }

        if (is_string($telegramData['telegram_username']) && $telegramData['telegram_username'] !== '') {
            return '@'.$telegramData['telegram_username'];
        }

        return 'Telegram User '.$telegramData['telegram_user_id'];
    }
}
