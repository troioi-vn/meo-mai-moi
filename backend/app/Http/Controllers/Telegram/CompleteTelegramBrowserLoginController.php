<?php

declare(strict_types=1);

namespace App\Http\Controllers\Telegram;

use App\Services\SignInMethods;
use App\Services\Telegram\TelegramIdentityConflict;
use App\Services\Telegram\TelegramOidc;
use App\Services\Telegram\TelegramOnboarding;
use App\Services\TelegramUserAuthService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class CompleteTelegramBrowserLoginController
{
    public function __invoke(Request $request, TelegramOidc $oidc, SignInMethods $methods, TelegramUserAuthService $auth, TelegramOnboarding $onboarding): RedirectResponse
    {
        $session = $request->session();
        $guard = Auth::guard('web');
        $flow = $oidc->claim($session->getId(), $request->query('state'), $guard->id());
        if (! $flow) {
            return $this->back($guard->check() ? '/settings/account?telegram=bot' : '/login?telegram_restart=bot');
        }
        $data = $oidc->exchange($flow, $request->has('error') ? null : $request->query('code'));
        if ($flow['proof'] !== null) {
            $error = $methods->prove($flow['proof'], 'telegram', $data);

            return $this->back($error === 'invalid_token' ? '/settings/account?telegram=bot' : '/settings/account');
        }

        $path = $flow['path'] ?? '/';
        try {
            if ($data) {
                $user = $auth->authenticate($data);
                if (! $user) {
                    $token = $onboarding->start($data, $path, $flow['locale'], 'choice');
                    $session->put('telegram_origin', $token);
                    $session->forget('telegram_account');

                    return $this->back('/login?onboarding='.$token.'&redirect='.rawurlencode($path));
                }
                if (! $user->is_banned) {
                    $guard->login($user, true);
                    $session->regenerate();

                    return $this->back($path);
                }
            }
        } catch (TelegramIdentityConflict) {
            return $this->back('/login?telegram_restart=conflict&redirect='.rawurlencode($path));
        }

        return $this->back('/login?telegram_restart=bot&redirect='.rawurlencode($path));
    }

    private function back(string $path): RedirectResponse
    {
        return redirect($path)->header('Cache-Control', 'no-store')->header('Referrer-Policy', 'no-referrer');
    }
}
