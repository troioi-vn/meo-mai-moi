<?php

declare(strict_types=1);

namespace App\Http\Controllers\Telegram;

use App\Services\FrontendPathService;
use App\Services\Telegram\TelegramLoginLinkService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class ConsumeTelegramLoginReturnController
{
    public function __invoke(Request $request, TelegramLoginLinkService $loginLinkService, FrontendPathService $paths): RedirectResponse
    {
        $token = (string) $request->query('token', '');
        $result = $loginLinkService->consumeReturnToken($token);

        if ($result === null) {
            $path = $loginLinkService->retryPath($token);

            return redirect('/login?via=telegram&expired=telegram'.($path ? '&redirect='.rawurlencode($path) : ''))->header('Referrer-Policy', 'no-referrer');
        }

        if ($request->user() && ! $request->user()->is($result['user'])) {
            return redirect('/settings/account?telegram=account-conflict')->header('Referrer-Policy', 'no-referrer');
        }

        Auth::guard('web')->login($result['user'], true);
        $request->session()->regenerate();

        return redirect()->to($paths->mark($result['redirect_path'], 'from=telegram'))
            ->header('Referrer-Policy', 'no-referrer');
    }
}
