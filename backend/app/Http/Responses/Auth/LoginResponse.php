<?php

declare(strict_types=1);

namespace App\Http\Responses\Auth;

use App\Models\User;
use Laravel\Fortify\Contracts\LoginResponse as LoginResponseContract;

class LoginResponse implements LoginResponseContract
{
    /**
     * Create an HTTP response that represents the object.
     *
     * For SPA with cookie-based auth: return JSON for API requests,
     * redirect to frontend for web requests
     */
    public function toResponse($request)
    {
        /** @var User|null $user */
        $user = $request->user();

        $token = $request->input('onboarding');
        if ($user && is_string($token) && in_array($token, [$request->session()->get('telegram_origin'), $request->session()->get('google_onboarding')], true)) {
            $request->session()->put('telegram_account', ['token' => $token, 'id' => $user->id, 'email' => $user->email]);
        }

        // For JSON requests (SPA): return user data
        if ($request->expectsJson()) {
            return response()->json([
                'success' => true,
                'data' => [
                    'user' => $user,
                    'two_factor' => false,
                ],
            ], 200);
        }

        // For web requests: redirect to frontend
        return redirect()->intended(config('app.frontend_url'));
    }
}
