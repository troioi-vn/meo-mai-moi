<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\SignInRequest;
use App\Models\User;
use App\Services\Telegram\TelegramIdentityConflict;
use App\Services\Telegram\TelegramIdentityService;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SignInMethods
{
    public function __construct(
        private TelegramIdentityService $telegram,
        private TelegramAccountService $accounts,
    ) {}

    /** @return array<string, mixed> */
    public function status(User $user, string $session): array
    {
        $request = SignInRequest::whereKey($user->id)->where('session_hash', hash('sha256', $session))
            ->where('expires_at', '>', now())->first();
        $id = $this->accounts->signInId($user);

        return [
            'account_id' => $user->id,
            'email' => $user->hasTelegramPlaceholderEmail() ? null : $user->email,
            'password' => $user->canSignInWithPassword(),
            'pending_email' => DB::table('pending_emails')->where('user_id', $user->id)->where('expires_at', '>', now())->value('email'),
            'google_connected' => filled($user->google_id),
            'google' => filled($user->google_id) ? $user->google_email : null,
            'telegram' => $id ? $this->telegramLabel($id, $user->telegram_username) : null,
            'request' => $request ? [
                'action' => $request->action,
                'provider' => $request->provider,
                'identity' => $request->proof['label'] ?? null,
                'confirmation' => $request->confirmation,
                'error' => $request->error,
            ] : null,
        ];
    }

    private function telegramLabel(int $id, ?string $username): string
    {
        return $username ? '@'.$username : '#'.$id;
    }

    public function start(User $user, string $session, string $provider, string $action): string
    {
        $token = Str::random(40);
        SignInRequest::upsert([[
            'user_id' => $user->id, 'session_hash' => hash('sha256', $session),
            'token_hash' => hash('sha256', $token), 'provider' => $provider, 'action' => $action,
            'issued_at_ms' => now()->getTimestampMs(), 'expires_at' => now()->addMinutes(5),
            'proof' => null, 'confirmation' => null, 'error' => null,
        ]], ['user_id']);

        return $token;
    }

    public function cancel(User $user, string $session): void
    {
        SignInRequest::whereKey($user->id)->where('session_hash', hash('sha256', $session))->delete();
    }

    // External callbacks can only deposit evidence. Only the original session can
    // read a confirmation, which is minted after the provider identity is fixed.
    /** @param array<string, mixed>|null $proof */
    public function prove(string $token, string $provider, ?array $proof): ?string
    {
        return DB::transaction(function () use ($token, $provider, $proof): ?string {
            $request = SignInRequest::where('token_hash', hash('sha256', $token))->where('provider', $provider)
                ->whereNull('proof')->whereNull('error')->where('expires_at', '>', now())->lockForUpdate()->first();
            if (! $request) {
                return 'invalid_token';
            }
            if (! $proof) {
                $request->update(['error' => 'invalid_token']);

                return 'invalid_token';
            }
            $user = User::findOrFail($request->user_id);
            if ($provider === 'telegram') {
                $proof['auth_date_ms'] = min($request->issued_at_ms, $proof['auth_date_ms']);
                $proof['label'] = $this->telegramLabel($proof['telegram_user_id'], $proof['telegram_username']);
            }
            try {
                $this->validateProof($user, $request, $proof);
            } catch (TelegramIdentityConflict $e) {
                $request->update(['error' => $e->reason]);

                return $e->reason;
            }
            $request->update(['proof' => $proof, 'confirmation' => Str::random(40)]);

            return null;
        }, 3);
    }

    /** @param array<string, mixed> $proof */
    private function validateProof(User $user, SignInRequest $request, array $proof): void
    {
        $connecting = $request->action === 'connect';
        if ($request->provider === 'telegram') {
            if ($connecting) {
                $this->telegram->linkTarget($user, $proof);
            } elseif (! $user->is($this->telegram->resolveForUpdate($proof))) {
                throw new TelegramIdentityConflict;
            }

            return;
        }
        $conflict = $connecting
            ? filled($user->google_id) || User::where('google_id', $proof['id'])->exists()
            : $user->google_id !== $proof['id'];
        if ($conflict) {
            throw new TelegramIdentityConflict;
        }
    }

    public function confirm(User $user, string $session, string $action, ?string $confirmation, ?string $password = null): void
    {
        try {
            DB::transaction(function () use ($user, $session, $action, $confirmation, $password): void {
                $request = SignInRequest::whereKey($user->id)->lockForUpdate()->first();
                $current = User::lockForUpdate()->findOrFail($user->id);
                if ($password !== null) {
                    if (! in_array($action, ['remove-google', 'remove-telegram'], true)
                        || ! $current->canSignInWithPassword() || ! Hash::check($password, $current->password)) {
                        throw ValidationException::withMessages(['password' => __('validation.password_messages.current_incorrect')]);
                    }
                } else {
                    if (! $request || ! $request->confirmation || $request->confirmation !== $confirmation
                        || $request->session_hash !== hash('sha256', $session) || ! $request->expires_at->isFuture()
                        || $request->action !== $action || $action === 'remove-'.$request->provider) {
                        throw new TelegramIdentityConflict('invalid_token');
                    }
                    $this->validateProof($current, $request, $request->proof);
                    if ($action === 'connect') {
                        if ($request->provider === 'telegram') {
                            $this->telegram->link($current, $request->proof);
                        } else {
                            $this->accounts->preserveLegacyIdentity($current);
                            $current->forceFill(['google_id' => $request->proof['id'], 'google_email' => $request->proof['label']])->save();
                        }
                    }
                }
                $request?->delete();
                if ($action === 'remove-password') {
                    Password::deleteToken($current);
                    $current->update(['password' => null]);
                } elseif ($action === 'remove-google') {
                    $current->forceFill(['google_id' => null, 'google_email' => null, 'google_token' => null, 'google_refresh_token' => null])->save();
                } elseif ($action === 'remove-telegram' && ! $this->accounts->disconnect($current)) {
                    throw new TelegramIdentityConflict('last_method');
                } elseif ($action === 'delete') {
                    $user->tokens()->delete();
                    $user->delete();
                }
            }, 3);
        } catch (TelegramIdentityConflict|UniqueConstraintViolationException $e) {
            throw ValidationException::withMessages(['confirmation' => __('signin.'.($e instanceof TelegramIdentityConflict && $e->reason === 'invalid_token' ? 'expired' : 'conflict'))]);
        }
    }
}
