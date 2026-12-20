<?php

declare(strict_types=1);

namespace App\Http\Controllers\Telegram;

use App\Services\FrontendPathService;
use App\Services\Telegram\TelegramOidc;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class StartTelegramBrowserLoginController
{
    public function __invoke(Request $request, TelegramOidc $oidc, FrontendPathService $paths): RedirectResponse
    {
        if ($request->user()) {
            return redirect('/settings/account?telegram=account-conflict');
        }
        $path = $paths->sanitize($request->query('redirect'));
        if (! $oidc->enabled()) {
            return redirect('/login?telegram_restart=bot&redirect='.rawurlencode($path ?? '/'));
        }
        $locale = $request->query('locale');
        $locale = in_array($locale, config('locales.supported'), true) ? $locale : app()->getLocale();

        return redirect()->away($oidc->start($request->session()->getId(), $path, $locale))
            ->header('Cache-Control', 'no-store')->header('Referrer-Policy', 'no-referrer');
    }
}
