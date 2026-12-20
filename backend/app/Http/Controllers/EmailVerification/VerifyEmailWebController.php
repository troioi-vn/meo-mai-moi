<?php

declare(strict_types=1);

namespace App\Http\Controllers\EmailVerification;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\FrontendPathService;
use App\Traits\ApiResponseTrait;
use Illuminate\Auth\Events\Verified;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;

/**
 * Verify email address via web route and redirect to frontend
 */
class VerifyEmailWebController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(Request $request, FrontendPathService $paths, string $id, string $hash): RedirectResponse|Response
    {
        // Handle verification via web route; redirect to frontend with status
        // Find the user by ID
        $user = User::find($id);

        $frontend = config('app.frontend_url');

        if (! $user) {
            return redirect()->away(rtrim($frontend, '/').'/email/verify?error=invalid_link');
        }

        // Verify the hash matches the user's email
        if (! hash_equals((string) $hash, sha1($user->getEmailForVerification()))) {
            return redirect()->away(rtrim($frontend, '/').'/email/verify?error=invalid_link');
        }

        // Check if the URL is properly signed and not expired
        if (! $request->hasValidSignature()) {
            return redirect()->away(rtrim($frontend, '/').'/email/verify?error=expired_link');
        }

        if (! $user->hasVerifiedEmail() && $user->markEmailAsVerified()) {
            event(new Verified($user));
        }

        $guard = Auth::guard(config('fortify.guard', 'web'));
        if ($guard->check() && ! $guard->user()->is($user)) {
            return response()->view('sign-in-return', ['message' => __('signin.verified_elsewhere')])
                ->header('Cache-Control', 'no-store')
                ->header('Referrer-Policy', 'no-referrer');
        }

        $guard->login($user, true);
        $path = $paths->sanitize($request->query('redirect'));

        return redirect()->away(rtrim($frontend, '/').$paths->mark($path, 'verified=1'));
    }
}
