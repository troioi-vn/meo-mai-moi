<?php

declare(strict_types=1);

namespace App\Http\Controllers\Media;

use App\Http\Controllers\Controller;
use App\Support\Media\PrivateMedia;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

/**
 * Streams one file of a private media item to whoever holds a valid signed
 * link. The link is minted only inside responses that were authorized, so
 * the signature is the permission; it expires within the hour.
 */
class ShowPrivateMediaController extends Controller
{
    public function __invoke(string $uuid, string $expires, string $signature, string $path): Response
    {
        $expiresAt = (int) $expires;
        // Plain status responses: this route runs without a session, which
        // Laravel's HTML error pages need.
        if (! PrivateMedia::hasValidSignature($uuid, $expiresAt, $signature)) {
            return response('', 403, ['Cache-Control' => 'no-store']);
        }

        $resolved = PrivateMedia::file($uuid, $path);
        if ($resolved === null || ! Storage::disk($resolved[0])->exists($resolved[1])) {
            return response('', 404, ['Cache-Control' => 'no-store']);
        }
        [$disk, $file] = $resolved;

        $maxAge = max(0, $expiresAt - now()->getTimestamp());

        return Storage::disk($disk)->response($file, null, [
            'Cache-Control' => "private, max-age={$maxAge}",
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox",
            'X-Content-Type-Options' => 'nosniff',
            'Referrer-Policy' => 'no-referrer',
        ], 'inline');
    }
}
