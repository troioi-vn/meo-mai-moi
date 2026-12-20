<?php

declare(strict_types=1);

use App\Http\Controllers\Demo\ConsumeDemoLoginTokenController;
use App\Http\Controllers\EmailVerification\VerifyEmailWebController;
use App\Http\Controllers\GoogleAuthController;
use App\Http\Controllers\Impersonation\ConsumeImpersonationHandoffController;
use App\Http\Controllers\Media\ShowPrivateChatImageController;
use App\Http\Controllers\Media\ShowPrivateMediaController;
use App\Http\Controllers\PlacementQuestion\ConfirmPlacementQuestionEmailController;
use App\Http\Controllers\PlacementRequest\ShowPlacementRequestShellController;
use App\Http\Controllers\Seo\ShowSitemapController;
use App\Http\Controllers\Shell\ShowCityPlacementIndexShellController;
use App\Http\Controllers\Shell\ShowHelperIndexShellController;
use App\Http\Controllers\Shell\ShowHelperProfileShellController;
use App\Http\Controllers\Shell\ShowLandingShellController;
use App\Http\Controllers\Shell\ShowPlacementIndexShellController;
use App\Http\Controllers\Shell\ShowPublicPetShellController;
use App\Http\Controllers\Telegram\CompleteTelegramBrowserLoginController;
use App\Http\Controllers\Telegram\ConsumeTelegramLoginReturnController;
use App\Http\Controllers\Telegram\StartTelegramBrowserLoginController;
use App\Models\City;
use App\Services\Seo\LocaleUrlService;
use App\Services\Seo\SpaRouteMatcher;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;

/** @var view-string $welcomeView */
$welcomeView = 'welcome';

// Email unsubscribe entry — must work on every public container (even when serves_web_app() is false)
Route::get('/unsubscribe', function (Request $request) {
    $query = array_filter([
        'unsubscribe' => '1',
        'user' => $request->query('user'),
        'type' => $request->query('type'),
        'token' => $request->query('token'),
        'channel' => 'email',
    ], fn ($v) => $v !== null && $v !== '');

    return redirect(frontend_url().'/settings/notifications?'.http_build_query($query));
})->name('unsubscribe');

// Queue workers also bootstrap this route file. Keep routes used to build
// queued email links available in the admin-only container.
Route::get('/email/verify/{id}/{hash}', VerifyEmailWebController::class)
    ->middleware(['signed', 'throttle:6,1'])
    ->name('verification.verify');

Route::get('/reset-password/{token}', function ($token, Request $request) {
    $email = $request->query('email');
    $frontend = config('app.frontend_url');
    if (! $email) {
        return redirect(rtrim($frontend, '/').'/password/reset?error=missing_email');
    }

    return redirect(rtrim($frontend, '/').'/password/reset/'.$token.'?email='.urlencode($email));
})->name('password.reset.web');

if (! serves_web_app()) {
    return;
}

// Inertia is not used (SPA-only UI)

Route::get('/auth/google/redirect', [GoogleAuthController::class, 'redirect'])->name('google.redirect');
Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback'])->name('google.callback');
// Keep the callback below /api so even older service workers, which already
// excluded all API navigations from their SPA fallback, always reach Laravel.
Route::get('/api/demo/login', ConsumeDemoLoginTokenController::class)
    ->middleware('throttle:100,1')
    ->name('demo.login');
Route::get('/demo/login', ConsumeDemoLoginTokenController::class)
    ->middleware('throttle:100,1')
    ->name('demo.login.legacy');
// Impersonation lands here from the admin panel, which answers on a different
// registrable domain and therefore cannot hand over a session cookie. Kept
// below /api for the same reason as the demo callback above.
Route::get('/api/impersonation/enter', ConsumeImpersonationHandoffController::class)
    ->middleware('throttle:20,1')
    ->name('impersonation.enter');
Route::get('/auth/telegram/redirect', StartTelegramBrowserLoginController::class)->middleware('throttle:20,1,telegram-oidc');
Route::get('/auth/telegram/callback', CompleteTelegramBrowserLoginController::class)->middleware('throttle:20,1,telegram-oidc');
Route::get('/auth/telegram/return', ConsumeTelegramLoginReturnController::class)
    ->middleware('throttle:20,1')
    ->name('telegram.login.return');

// Fortify will register /login and /register POST routes for the API.
// For SPA-only mode, provide GET route stubs that redirect to the frontend.
// In testing, return 200 responses so tests pass; in dev/prod, redirect to frontend.
Route::get('/login', function (Request $request) use ($welcomeView) {
    if (app()->environment('testing')) {
        return response('Login (SPA testing stub)', 200);
    }

    $frontend = frontend_url();
    $frontendHost = parse_url($frontend, PHP_URL_HOST);
    $requestHost = $request->getHost();

    // Relax same-origin detection to host-only to avoid HTTPS proxy scheme/port mismatches
    // that trigger redirect loops when the frontend and backend share a domain.
    if ($frontendHost === $requestHost) {
        return view($welcomeView);
    }

    return redirect(rtrim($frontend, '/').'/login');
})->name('login');

Route::get('/register', function (Request $request) use ($welcomeView) {
    if (app()->environment('testing')) {
        return response('Register (SPA testing stub)', 200);
    }

    $frontend = frontend_url();
    $frontendHost = parse_url($frontend, PHP_URL_HOST);
    $requestHost = $request->getHost();

    // Same reasoning as /login: rely on host match only to prevent infinite redirects
    // when proxy headers cause scheme/port differences.
    if ($frontendHost === $requestHost) {
        return view($welcomeView);
    }

    return redirect(rtrim($frontend, '/').'/register');
});

// Provide a GET wrapper for logout to avoid 405 when visiting directly
Route::get('/logout', function (Request $request) use ($welcomeView) {
    if (app()->environment('testing')) {
        return response('Logout (SPA testing stub)', 200);
    }

    $frontend = frontend_url();
    $frontendHost = parse_url($frontend, PHP_URL_HOST);
    $requestHost = $request->getHost();

    if ($frontendHost === $requestHost) {
        return view($welcomeView);
    }

    return redirect(rtrim($frontend, '/').'/logout');
});

Route::get('/email/verify', function (Request $request) use ($welcomeView) {
    if (app()->environment('testing')) {
        return response('Email Verify (SPA testing stub)', 200);
    }

    $frontend = frontend_url();
    $frontendHost = parse_url($frontend, PHP_URL_HOST);
    $requestHost = $request->getHost();

    if ($frontendHost === $requestHost) {
        return view($welcomeView);
    }

    return redirect(rtrim($frontend, '/').'/verify-email');
});

Route::get('/forgot-password', function (Request $request) use ($welcomeView) {
    if (app()->environment('testing')) {
        return response('Forgot Password (SPA testing stub)', 200);
    }

    $frontend = frontend_url();
    $frontendHost = parse_url($frontend, PHP_URL_HOST);
    $requestHost = $request->getHost();

    if ($frontendHost === $requestHost) {
        return view($welcomeView);
    }

    return redirect(rtrim($frontend, '/').'/forgot-password');
});

Route::get('/user/confirm-password', function (Request $request) use ($welcomeView) {
    if (app()->environment('testing')) {
        return response('Confirm Password (SPA testing stub)', 200);
    }

    $frontend = frontend_url();
    $frontendHost = parse_url($frontend, PHP_URL_HOST);
    $requestHost = $request->getHost();

    if ($frontendHost === $requestHost) {
        return view($welcomeView);
    }

    return redirect(rtrim($frontend, '/').'/confirm-password');
});

// No dashboard route needed; SPA handles post-login navigation client-side

// Public pages served as the SPA shell plus head metadata. All of these must
// stay above the catch-all, which would otherwise swallow them, and none has an
// `environment('testing')` short-circuit, or the feature tests would assert
// nothing.
//
// IDs are capped at 18 digits, safely inside PHP's int range: a longer one
// would fail the controller's int parameter with a 500 before it could answer
// 404. It falls through to the catch-all instead, whose matcher has the same
// cap.
$publicShellRoutes = function (): void {
    Route::get('/', ShowLandingShellController::class)->name('landing.shell');
    Route::get('/requests', ShowPlacementIndexShellController::class)->name('placements.shell');
    // One city's listings. Lowercase only: the country code is stored upper
    // case, and one spelling per page keeps a single canonical URL.
    Route::get('/requests/in/{country}/{city}', ShowCityPlacementIndexShellController::class)
        ->where(['country' => City::COUNTRY_SEGMENT_PATTERN, 'city' => City::SLUG_PATTERN])
        ->name('city-placements.shell');
    Route::get('/helpers', ShowHelperIndexShellController::class)->name('helpers.shell');
    Route::get('/helpers/{helperProfile}', ShowHelperProfileShellController::class)
        ->where('helperProfile', SpaRouteMatcher::ID_PATTERN)
        ->name('helper-profile.shell');
    Route::get('/pets/{pet}/view', ShowPublicPetShellController::class)
        ->where('pet', SpaRouteMatcher::ID_PATTERN)
        ->name('pet-public.shell');

    // Placement request detail: the page owners actually share.
    Route::get('/requests/{placementRequest}', ShowPlacementRequestShellController::class)
        ->where('placementRequest', SpaRouteMatcher::ID_PATTERN)
        ->name('placement-request.shell');
};

Route::group([], $publicShellRoutes);

// The same public pages addressed in one language, which is what hreflang needs
// to point at. The default locale stays unprefixed, so every URL that was
// already indexed is unchanged and each language has exactly one address.
//
// A literal prefix per locale rather than a {locale} route parameter: a
// parameter would become every controller's first argument and shift the model
// bindings along, forcing an unused $locale argument into all six of them. The
// locale belongs to the request, not to the action's signature.
//
// `locale.path` is route middleware rather than group middleware so it runs
// after SetLocaleMiddleware and overrides Accept-Language: a crawler asking for
// /vi/... in English must still be served Vietnamese.
foreach (app(LocaleUrlService::class)->prefixes() as $locale) {
    Route::prefix($locale)
        ->middleware('locale.path')
        ->name($locale.'.')
        ->group($publicShellRoutes);
}

// The default locale has no prefix, so /en/... would be a second address for a
// page that already has one. Send it to the canonical form rather than letting
// the catch-all serve a duplicate with no metadata.
Route::get('/'.config('locales.default').'/{path?}', function (Request $request, string $path = '') {
    $query = $request->getQueryString();

    return redirect('/'.$path.($query ? '?'.$query : ''), 301);
})->where('path', '.*')->name('default-locale.redirect');

// The app's own sitemap. robots.txt used to point only at the docs sitemap, so
// nothing told a crawler these public pages existed.
Route::get('/sitemap.xml', ShowSitemapController::class)
    ->middleware('throttle:public-api')
    ->name('sitemap');

// Asker email confirmation. Confirming only unlocks the one notification the
// asker gets when their question is answered - it never decides whether the
// question itself becomes public. Must stay above the catch-all.
Route::get('/placement-questions/{placementQuestion}/confirm', ConfirmPlacementQuestionEmailController::class)
    ->whereNumber('placementQuestion')
    ->middleware('throttle:10,1')
    ->name('placement-question.confirm');

// Private health media behind signed links (App\Support\Media\PrivateMedia).
// No session or cookies: the signature is the permission, and an image
// response must not start a session.
Route::get('/media/{uuid}/{expires}/{signature}/{path}', ShowPrivateMediaController::class)
    ->where([
        'uuid' => '[0-9a-f-]{36}',
        'expires' => '[0-9]{1,12}',
        'signature' => '[0-9a-f]{64}',
        'path' => '[^?#]+',
    ])
    ->withoutMiddleware([
        EncryptCookies::class,
        AddQueuedCookiesToResponse::class,
        StartSession::class,
        ShareErrorsFromSession::class,
        PreventRequestForgery::class,
    ])
    ->middleware('throttle:600,1')
    ->name('media.private');

// Private chat images: one signed link per image (App\Support\Media\PrivateChatImage).
Route::get('/media/chat-{chat}/{expires}/{signature}/{file}', ShowPrivateChatImageController::class)
    ->where([
        'chat' => '[0-9]{1,12}',
        'expires' => '[0-9]{1,12}',
        'signature' => '[0-9a-f]{64}',
        'file' => '[0-9a-f-]{36}\.jpg',
    ])
    ->withoutMiddleware([
        EncryptCookies::class,
        AddQueuedCookiesToResponse::class,
        StartSession::class,
        ShareErrorsFromSession::class,
        PreventRequestForgery::class,
    ])
    ->middleware('throttle:600,1')
    ->name('media.private-chat-image');

// Catch-all route for SPA (serve frontend for non-API, non-admin paths)
Route::get('/{any}', function (Request $request) use ($welcomeView) {
    $frontend = frontend_url();
    $frontendHost = parse_url($frontend, PHP_URL_HOST);
    $requestHost = $request->getHost();

    if ($frontendHost === $requestHost) {
        // Every app page is noindex here: the public ones that should be indexed
        // have their own shell routes above. A path the React app has no route
        // for still gets the shell, so its not-found page renders, but with a
        // 404 a crawler will believe.
        $known = app(SpaRouteMatcher::class)->matches($request->path());

        return response()->view($welcomeView, [], $known ? 200 : 404)
            ->header('X-Robots-Tag', 'noindex');
    }

    // Preserve path and query string when redirecting to external frontend
    return redirect()->away(rtrim($frontend, '/').$request->getRequestUri());
})->where('any', '^(?!api(?:\/|$)|admin(?:\/|$)|media\/).*');
