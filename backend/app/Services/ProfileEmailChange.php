<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\User;

final class ProfileEmailChange
{
    /** Return the address to store, or null if the change is forbidden. */
    public static function resolve(User $user, string $address): ?string
    {
        // A change in capitalization must not rewrite a sign-in address.
        if (strcasecmp($user->email, $address) === 0) {
            return $user->email;
        }

        if ($user->hasVerifiedEmail() || $user->hasTelegramPlaceholderEmail()
            || str_ends_with(strtolower($address), '@telegram.meo-mai-moi.local')) {
            return null;
        }

        return $address;
    }
}
