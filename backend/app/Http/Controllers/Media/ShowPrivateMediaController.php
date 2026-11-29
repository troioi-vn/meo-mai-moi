<?php

declare(strict_types=1);

namespace App\Http\Controllers\Media;

use App\Http\Controllers\Controller;
use App\Support\Media\PrivateMedia;
use Illuminate\Support\Facades\Storage;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\MediaLibrary\Support\PathGenerator\PathGeneratorFactory;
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

        $media = Media::query()->where('uuid', $uuid)->first();
        $resolved = $media !== null && PrivateMedia::isServedPrivately($media)
            ? $this->resolve($media, $path)
            : null;
        if ($resolved === null) {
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

    /**
     * Only files this media item really has: the original, its generated
     * conversions, and its responsive images. Anything else, including any
     * `..`, is not found.
     *
     * @return array{0: string, 1: string}|null
     */
    private function resolve(Media $media, string $path): ?array
    {
        $base = PathGeneratorFactory::create($media)->getPath($media);
        $requested = $base.$path;

        if ($requested === $media->getPathRelativeToRoot()) {
            return [$media->disk, $requested];
        }

        $conversionsDisk = $media->conversions_disk ?: $media->disk;
        foreach (array_keys(array_filter($media->generated_conversions ?? [])) as $conversion) {
            if ($requested === $media->getPathRelativeToRoot((string) $conversion)) {
                return [$conversionsDisk, $requested];
            }
        }

        $responsiveDirectory = PathGeneratorFactory::create($media)->getPathForResponsiveImages($media);
        foreach ($media->responsive_images ?? [] as $set) {
            foreach ($set['urls'] ?? [] as $fileName) {
                if ($requested === $responsiveDirectory.$fileName) {
                    return [$conversionsDisk, $requested];
                }
            }
        }

        return null;
    }
}
