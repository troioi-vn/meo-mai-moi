<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class TelegramUserAuthService
{
    /**
     * Find or create a user by Telegram user ID and log in.
     *
     * @param  array{
     *   telegram_user_id: int,
     *   telegram_chat_id?: ?string,
     *   telegram_username: ?string,
     *   telegram_first_name: ?string,
     *   telegram_last_name: ?string,
     *   telegram_photo_url: ?string,
     *   auth_date: int,
     *   query_id?: ?string,
     * }  $telegramData
     * @return array{user: User, created: bool}
     */
    public function findOrCreateAndLogin(array $telegramData, Request $request, ?string $locale = null): array
    {
        $chatId = $this->extractChatId($telegramData);
        $user = $this->findExistingUser((int) $telegramData['telegram_user_id'], $chatId);

        if ($user === null) {
            $user = DB::transaction(
                fn (): User => $this->createTelegramUser($telegramData, $locale)
            );
            $created = true;
        } else {
            $this->refreshTelegramUser($user, $telegramData, $chatId);
            $created = false;
        }

        $this->logIntoSession($request, $user);

        return ['user' => $user, 'created' => $created];
    }

    /**
     * @param  array{telegram_chat_id?: ?string}  $telegramData
     */
    private function extractChatId(array $telegramData): ?string
    {
        if (! isset($telegramData['telegram_chat_id']) || ! is_string($telegramData['telegram_chat_id'])) {
            return null;
        }

        $chatId = trim($telegramData['telegram_chat_id']);

        return $chatId !== '' ? $chatId : null;
    }

    private function findExistingUser(int $telegramUserId, ?string $chatId): ?User
    {
        $user = User::where('telegram_user_id', $telegramUserId)->first();
        if ($user !== null) {
            return $user;
        }

        if ($chatId !== null) {
            $user = User::where('telegram_chat_id', $chatId)
                ->whereNull('telegram_user_id')
                ->first();

            if ($user !== null) {
                return $user;
            }
        }

        // Disconnecting clears the identity columns but keeps the generated placeholder
        // address, which still uniquely names this Telegram account. Without this the
        // orphaned row is unreachable and blocks every future sign-in from the same user.
        return User::where('email', $this->buildTelegramEmail($telegramUserId))->first();
    }

    /**
     * @param  array{
     *   telegram_user_id: int,
     *   telegram_username: ?string,
     *   telegram_first_name: ?string,
     *   telegram_last_name: ?string,
     *   telegram_photo_url: ?string
     * }  $telegramData
     */
    private function createTelegramUser(array $telegramData, ?string $locale): User
    {
        $user = User::create($this->buildUserData($telegramData, $locale));
        $user->forceFill(['email_verified_at' => now()])->save();

        return $user;
    }

    /**
     * @param  array{
     *   telegram_user_id: int,
     *   telegram_username: ?string,
     *   telegram_first_name: ?string,
     *   telegram_last_name: ?string,
     *   telegram_photo_url: ?string
     * }  $telegramData
     * @return array<string, mixed>
     */
    private function buildUserData(array $telegramData, ?string $locale): array
    {
        $userData = [
            'name' => $this->buildDisplayName($telegramData),
            'email' => $this->buildTelegramEmail($telegramData['telegram_user_id']),
            'password' => null,
            'telegram_user_id' => $telegramData['telegram_user_id'],
            'telegram_username' => $telegramData['telegram_username'],
            'telegram_first_name' => $telegramData['telegram_first_name'],
            'telegram_last_name' => $telegramData['telegram_last_name'],
            'telegram_photo_url' => $telegramData['telegram_photo_url'],
            'telegram_last_authenticated_at' => now(),
        ];

        if ($locale !== null) {
            $userData['locale'] = $locale;
        }

        return $userData;
    }

    /**
     * @param  array{
     *   telegram_user_id: int,
     *   telegram_username: ?string,
     *   telegram_first_name: ?string,
     *   telegram_last_name: ?string,
     *   telegram_photo_url: ?string
     * }  $telegramData
     */
    private function refreshTelegramUser(User $user, array $telegramData, ?string $chatId): void
    {
        $user->update([
            'telegram_user_id' => $telegramData['telegram_user_id'],
            'telegram_chat_id' => $chatId ?? $user->telegram_chat_id,
            'telegram_username' => $telegramData['telegram_username'],
            'telegram_first_name' => $telegramData['telegram_first_name'],
            'telegram_last_name' => $telegramData['telegram_last_name'],
            'telegram_photo_url' => $telegramData['telegram_photo_url'],
            'telegram_last_authenticated_at' => now(),
        ]);
    }

    private function logIntoSession(Request $request, User $user): void
    {
        if (! $request->hasSession()) {
            return;
        }

        Auth::login($user, true);
        $request->session()->regenerate();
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

    private function buildTelegramEmail(int $telegramUserId): string
    {
        return sprintf('telegram_%d@telegram.meo-mai-moi.local', $telegramUserId);
    }
}
