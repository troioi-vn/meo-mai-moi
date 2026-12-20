<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Support\TelegramGoogleProvider;
use App\Models\User;
use App\Services\FrontendPathService;
use App\Services\SignInMethods;
use App\Services\Telegram\TelegramOnboarding;
use Exception;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Laravel\Socialite\Contracts\User as GoogleUser;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\GoogleProvider;
use Laravel\Socialite\Two\InvalidStateException;
use Laravel\Socialite\Two\User as SocialiteUser;

class GoogleAuthController extends Controller
{
    public function __construct(private FrontendPathService $paths, private TelegramOnboarding $onboarding) {}

    public function redirect(Request $request): RedirectResponse
    {
        abort_if($request->has(['proof', 'onboarding']), 422);
        $redirectPath = $this->paths->sanitize($request->string('redirect')->toString());

        $request->session()->forget(['state', 'google_redirect', 'google_proof', 'google_onboarding']);
        if ($request->has('onboarding')) {
            $token = $request->string('onboarding')->toString();
            $flow = $this->onboarding->existing($token);
            if ($flow === null) {
                return $this->restartTelegram($redirectPath);
            }
            $redirectPath = $flow['redirect'];
            $request->session()->put('google_onboarding', $token);
        }
        $request->session()->put('google_redirect', $redirectPath);
        if ($request->has('proof')) {
            $request->validate(['proof' => ['required', 'alpha_num:ascii', 'size:40']]);
            $request->session()->put('google_proof', $request->query('proof'));
        }

        /** @var GoogleProvider $provider */
        $provider = $request->has('onboarding')
            ? Socialite::buildProvider(TelegramGoogleProvider::class, config('services.google'))
            : Socialite::driver('google');

        if ($request->hasAny(['proof', 'onboarding'])) {
            $provider->with(['prompt' => 'select_account']);
        }

        return $provider
            ->scopes(['openid', 'profile', 'email'])
            ->redirect();
    }

    public function callback(Request $request, SignInMethods $methods): RedirectResponse|Response
    {
        // Never consume another tab's login or Settings proof for a stale callback.
        $restart = TelegramGoogleProvider::staleRestart($request);
        if ($restart !== null) {
            return $this->restartTelegram($this->paths->sanitize($restart['redirect']));
        }

        $proof = $request->session()->pull('google_proof');
        if ($proof !== null) {
            try {
                $google = Socialite::driver('google')->user();
                $identity = filled($google->getId()) && filled($google->getEmail()) && $this->hasVerifiedEmail($google)
                    ? ['id' => (string) $google->getId(), 'label' => $google->getEmail()] : null;
            } catch (Exception) {
                $identity = null;
            }
            $error = $methods->prove($proof, 'google', $identity);

            return response()->view('sign-in-return', ['message' => __($error !== null ? 'signin.failed' : 'signin.return')])->header('Cache-Control', 'no-store');
        }

        try {
            $googleUser = Socialite::driver('google')->user();
        } catch (InvalidStateException) {
            // Session expired or was lost between redirect and callback, or the
            // callback was replayed. The user just has to start again.
            Log::info('Google OAuth callback with stale or missing state');

            return $this->failure($request, 'oauth_failed');
        } catch (Exception $exception) {
            report($exception);

            return $this->failure($request, 'oauth_failed');
        }

        if (blank($googleUser->getId())) {
            return $this->failure($request, 'oauth_failed');
        }

        $token = $request->session()->get('google_onboarding');
        if ($token !== null && $this->onboarding->existing($token) === null) {
            return $this->restartTelegram($this->consumeRedirect($request));
        }
        $existingGoogleUser = User::where('google_id', $googleUser->getId())->first();

        if (Auth::check() && ! Auth::user()->is($existingGoogleUser)) {
            return $this->redirectToFrontend('/settings/account');
        }

        if ($token !== null) {
            if (! $existingGoogleUser) {
                return $this->failure($request, 'unknown_google');
            }
            Auth::login($existingGoogleUser, true);
            $request->session()->regenerate();
            $request->session()->put('telegram_account', ['token' => $token, 'id' => $existingGoogleUser->id, 'google' => (string) $googleUser->getId()]);

            return $this->loginPage([
                'onboarding' => $token,
                'redirect' => $this->consumeRedirect($request),
            ]);
        }

        if ($existingGoogleUser) {
            $this->updateGoogleFields($existingGoogleUser, $googleUser);

            Auth::login($existingGoogleUser, true);
            $request->session()->regenerate();

            return $this->redirectToFrontend($this->consumeRedirect($request));
        }

        $email = $googleUser->getEmail();

        if (! $email) {
            return $this->failure($request, 'missing_email');
        }

        if (! $this->hasVerifiedEmail($googleUser)) {
            return $this->failure($request, 'email_not_verified');
        }

        // An email match is not proof of control of the existing account.
        $email = trim($email);
        if (User::whereRaw('lower(email) = lower(?)', [$email])->exists()) {
            return $this->failure($request, 'email_exists');
        }

        $user = DB::transaction(function () use ($googleUser, $email): User {
            $user = User::create([
                'name' => $googleUser->getName() ?: 'Google User',
                'email' => $email,
                'password' => null,
                'google_id' => $googleUser->getId(),
                'google_token' => $googleUser->token ?? null,
                'google_refresh_token' => $googleUser->refreshToken ?? null,
            ]);

            // Consider Google emails verified by default
            $user->forceFill(['email_verified_at' => Carbon::now(), 'google_email' => $email])->save();

            return $user;
        });

        $this->maybeSetAvatarFromGoogle($user, $googleUser->getAvatar());

        Auth::login($user, true);
        $request->session()->regenerate();

        return $this->redirectToFrontend($this->consumeRedirect($request));
    }

    private function hasVerifiedEmail(GoogleUser $googleUser): bool
    {
        if (! $googleUser instanceof SocialiteUser) {
            return false;
        }

        return filter_var($googleUser->getRaw()['email_verified'] ?? false, FILTER_VALIDATE_BOOLEAN);
    }

    private function updateGoogleFields(User $user, GoogleUser $googleUser): void
    {
        $user->forceFill([
            'google_token' => $googleUser->token ?? null,
            'google_refresh_token' => $googleUser->refreshToken ?? null,
        ]);

        if ($this->hasVerifiedEmail($googleUser) && filled($googleUser->getEmail())) {
            $user->google_email = $googleUser->getEmail();
        }
        if (! $user->email_verified_at && $this->hasVerifiedEmail($googleUser)
            && strcasecmp($user->email, (string) $googleUser->getEmail()) === 0) {
            $user->email_verified_at = Carbon::now();
        }

        $user->save();
    }

    private function maybeSetAvatarFromGoogle(User $user, ?string $avatarUrl): void
    {
        if (! $this->isValidGoogleAvatarUrl($avatarUrl)) {
            return;
        }

        if ($user->getMedia('avatar')->isNotEmpty()) {
            return;
        }

        $this->downloadAndAttachAvatar($user, $avatarUrl);
    }

    private function isValidGoogleAvatarUrl(?string $avatarUrl): bool
    {
        if (! $avatarUrl) {
            return false;
        }

        $parsedUrl = parse_url($avatarUrl);
        if (! is_array($parsedUrl)) {
            return false;
        }

        $scheme = strtolower($parsedUrl['scheme'] ?? '');
        $host = strtolower($parsedUrl['host'] ?? '');
        if ($scheme !== 'https' || ! $host) {
            return false;
        }

        $allowedHosts = [
            'googleusercontent.com',
            'ggpht.com',
        ];

        foreach ($allowedHosts as $allowedHost) {
            if ($host === $allowedHost || str_ends_with($host, '.'.$allowedHost)) {
                return true;
            }
        }

        return false;
    }

    private function downloadAndAttachAvatar(User $user, string $avatarUrl): void
    {
        $tmpFile = null;

        try {
            $response = Http::timeout(5)
                ->withUserAgent((string) (config('app.name', 'MeoMaiMoi')).'/1.0 (avatar fetch)')
                ->get($avatarUrl);

            if (! $response->ok()) {
                return;
            }

            $contentType = $response->header('Content-Type');
            $extension = $this->getImageExtensionFromContentType($contentType);
            if (! $extension) {
                return;
            }

            $body = $response->body();
            $maxSize = 5 * 1024 * 1024; // 5MB
            if (strlen($body) > $maxSize) {
                return;
            }

            $tmpPath = tempnam(sys_get_temp_dir(), 'google-avatar-');
            if (! $tmpPath) {
                return;
            }

            $tmpFile = $tmpPath.'.'.$extension;
            if (! rename($tmpPath, $tmpFile)) {
                return;
            }

            file_put_contents($tmpFile, $body);

            $user->addMedia($tmpFile)
                ->usingFileName('google-avatar.'.$extension)
                ->toMediaCollection('avatar');
        } catch (Exception $exception) {
            report($exception);
        } finally {
            if (isset($tmpFile) && file_exists($tmpFile)) {
                unlink($tmpFile);
            }
        }
    }

    private function getImageExtensionFromContentType(?string $contentType): ?string
    {
        if (! $contentType || ! str_starts_with(strtolower($contentType), 'image/')) {
            return null;
        }

        return match (strtolower(trim(explode(';', $contentType)[0]))) {
            'image/png' => 'png',
            'image/gif' => 'gif',
            'image/webp' => 'webp',
            'image/jpeg', 'image/jpg' => 'jpg',
            default => null,
        };
    }

    private function restartTelegram(?string $destination): RedirectResponse
    {
        return $this->loginPage(['telegram_restart' => 'expired', 'redirect' => $destination]);
    }

    private function failure(Request $request, string $error): RedirectResponse
    {
        return $this->loginPage([
            'error' => $error,
            'redirect' => $this->consumeRedirect($request),
            'onboarding' => $request->session()->get('google_onboarding'),
        ]);
    }

    /** @param array<string, string|null> $params */
    private function loginPage(array $params): RedirectResponse
    {
        // The length limit applies to the local destination before encoding,
        // not to the fixed login route and its additional parameters.
        return redirect()->away(frontend_url().'/login?'.http_build_query($params));
    }

    private function consumeRedirect(Request $request): ?string
    {
        return $this->paths->sanitize($request->session()->pull('google_redirect'));
    }

    private function redirectToFrontend(?string $path = null): RedirectResponse
    {
        $targetPath = $this->paths->sanitize($path) ?? '/account/pets';

        return redirect()->away(frontend_url().$targetPath);
    }
}
