<?php

declare(strict_types=1);

namespace App\Http\Support;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Laravel\Socialite\Two\GoogleProvider;

/** Socialite still stores and validates the entire state against the browser session. */
final class TelegramGoogleProvider extends GoogleProvider
{
    private const PURPOSE = 'telegram-google-restart:';

    protected function getState(): string
    {
        $nonce = parent::getState();
        $destination = $this->request->session()->get('google_redirect');
        if ($destination !== null) {
            Cache::put(self::PURPOSE.$nonce, $destination, now()->addMinutes(15));
        }

        // Keep the destination, onboarding token and identity out of Google's URL.
        return 'tg.'.Crypt::encryptString(self::PURPOSE.$nonce);
    }

    /**
     * A stale callback can only offer a new Telegram request. Even after the
     * destination expires, a genuine Telegram callback must not offer signup.
     *
     * @return array{redirect: ?string}|null
     */
    public static function staleRestart(Request $request): ?array
    {
        $state = $request->query('state');
        if (! is_string($state) || ! str_starts_with($state, 'tg.') || strlen($state) > 1024) {
            return null;
        }

        $expected = $request->session()->get('state');
        if ($request->session()->has('google_onboarding') && is_string($expected) && hash_equals($expected, $state)) {
            // Socialite must still validate and consume this state before any sign-in.
            return null;
        }

        try {
            $key = Crypt::decryptString(substr($state, 3));
        } catch (DecryptException) {
            return null;
        }

        if (! str_starts_with($key, self::PURPOSE)) {
            return null;
        }

        return ['redirect' => Cache::get($key)];
    }
}
