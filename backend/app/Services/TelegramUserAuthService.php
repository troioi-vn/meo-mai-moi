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

    /**
     * @param  array<string, mixed>  $data
     * @return array{user: User, created: bool}
     */
    public function findOrCreate(array $data, ?string $locale = null, ?User $sessionUser = null): array
    {
        return DB::transaction(function () use ($data, $locale, $sessionUser): array {
            $user = $this->identity->resolveForUpdate($data);
            if ($sessionUser && ! $sessionUser->is($user)) {
                throw new TelegramIdentityConflict;
            }

            $profile = $this->identity->profile($data);
            if ($user) {
                $user->update($profile);

                return ['user' => $user, 'created' => false];
            }

            if ($locale !== null) {
                $profile['locale'] = $locale;
            }
            $user = User::create($profile + [
                'name' => $this->buildDisplayName($data),
                'email' => $this->identity->placeholder($data['telegram_user_id']),
                'password' => null,
            ]);
            $user->forceFill(['email_verified_at' => now()])->save();

            return ['user' => $user, 'created' => true];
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
