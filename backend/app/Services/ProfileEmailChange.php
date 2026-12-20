<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\User;
use Illuminate\Validation\ValidationException;

final class ProfileEmailChange
{
    public static function resolve(User $user, string $address): string
    {
        // A change in capitalization must not rewrite a sign-in address.
        if (strcasecmp($user->email, $address) === 0) {
            return $user->email;
        }

        if ($user->hasVerifiedEmail() || $user->hasTelegramPlaceholderEmail()
            || str_ends_with(strtolower($address), '@telegram.meo-mai-moi.local')) {
            throw ValidationException::withMessages(['email' => __('messages.auth.email_change_forbidden_verified')]);
        }

        return $address;
    }
}
