<?php

declare(strict_types=1);

namespace App\Actions\Fortify;

use App\Models\User;
use App\Services\SettingsService;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Laravel\Fortify\Contracts\CreatesNewUsers;
use Laravel\Jetstream\Jetstream;

class CreateNewUser implements CreatesNewUsers
{
    use PasswordValidationRules;

    private SettingsService $settingsService;

    public function __construct(SettingsService $settingsService)
    {
        $this->settingsService = $settingsService;
    }

    /**
     * Validate and create a newly registered user.
     *
     * @param  array<string, string>  $input
     */
    public function create(array $input): User
    {
        Validator::make($input, [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'not_regex:/@telegram\.meo-mai-moi\.local$/i', 'unique:users'],
            'password' => $this->passwordRules(),
            'terms' => Jetstream::hasTermsAndPrivacyPolicyFeature() ? ['accepted', 'required'] : '',
        ])->validate();

        // Check if email verification is required
        $emailVerificationRequired = $this->settingsService->isEmailVerificationRequired();

        /** @var User $user */
        $user = User::create([
            'name' => $input['name'],
            'email' => $input['email'],
            'password' => Hash::make($input['password']),
            'email_verified_at' => $emailVerificationRequired ? null : now(), // Auto-verify if not required
            'locale' => $this->resolveLocale(),
        ]);

        // NOTE: Do not send the email verification here.
        // RegisterResponse handles sending the verification email and
        // provides appropriate feedback to the client. Sending here as well
        // can cause duplicate emails.

        // Session login handled by Fortify; do not force login here

        return $user;
    }

    /**
     * Persist the request-resolved locale (SetLocaleMiddleware has already run,
     * so app()->getLocale() reflects Accept-Language), validated with 'en' fallback.
     */
    private function resolveLocale(): string
    {
        /** @var array<string> $supported */
        $supported = config('locales.supported', ['en']);

        $current = app()->getLocale();

        return in_array($current, $supported, true) ? $current : 'en';
    }
}
