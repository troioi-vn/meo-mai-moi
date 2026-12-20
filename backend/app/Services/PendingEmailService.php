<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PendingEmailService
{
    public function __construct(private TelegramAccountService $accounts) {}

    public function send(User $user, string $email): void
    {
        $email = strtolower(trim($email));
        DB::transaction(function () use ($user, $email): void {
            $current = User::lockForUpdate()->findOrFail($user->id);
            $this->checkAddress($current, $email);
            $token = Str::random(64);
            DB::table('pending_emails')->upsert([[
                'user_id' => $current->id, 'email' => $email,
                'token_hash' => hash('sha256', $token), 'expires_at' => now()->addHour(),
            ]], ['user_id']);
            $url = frontend_url().'/password/reset/setup?email='.rawurlencode($email).'#'.$token;
            Mail::raw(__('signin.body', ['name' => $current->name])."\n\n".$url, function (Message $message) use ($email): void {
                $message->to($email)->subject(__('signin.subject'));
            });
        });
    }

    public function cancel(User $user): void
    {
        DB::table('pending_emails')->where('user_id', $user->id)->delete();
    }

    private function checkAddress(User $user, string $email): void
    {
        if (! $user->hasTelegramPlaceholderEmail() || str_ends_with($email, '@telegram.meo-mai-moi.local')
            || User::whereRaw('lower(email) = ?', [$email])->exists()) {
            throw ValidationException::withMessages(['email' => __('signin.conflict')]);
        }
    }

    public function complete(string $email, string $token, string $password, ?User $sessionUser): void
    {
        $pending = DB::table('pending_emails')->where('token_hash', hash('sha256', $token))->where('email', $email)->where('expires_at', '>', now());
        $id = $pending->value('user_id');
        if (! $id || ($sessionUser && $sessionUser->id !== $id)) {
            throw ValidationException::withMessages(['token' => __('signin.expired')]);
        }
        try {
            DB::transaction(function () use ($id, $pending, $email, $password): void {
                $user = User::lockForUpdate()->findOrFail($id);
                if (! $pending->delete()) {
                    throw ValidationException::withMessages(['token' => __('signin.expired')]);
                }
                $this->checkAddress($user, $email);
                $this->accounts->preserveLegacyIdentity($user);
                $user->forceFill(['email' => $email, 'email_verified_at' => now(), 'password' => Hash::make($password)])->save();
            });
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => __('signin.conflict')]);
        }
    }
}
