<?php

declare(strict_types=1);

namespace App\Support\Media;

use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\VaccinationRecord;
use Illuminate\Database\Eloquent\Relations\Relation;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\MediaLibrary\Support\PathGenerator\PathGeneratorFactory;

/**
 * Media only the people who may see its record should open.
 *
 * Files live on the private disk and are reached through
 * /media/{uuid}/{expires}/{signature}/{file}. The API signs the URL while it
 * builds a response it has already authorized, so the link itself is the
 * permission and works in a plain <img>, in the PWA, and for MCP agents.
 * One signature covers every file of a media item (original, conversions,
 * responsive images), which is how Spatie's srcset concatenation stays signed.
 */
final class PrivateMedia
{
    public const DISK = 'private';

    /** URLs stay identical within a window, so caches and re-renders see one URL. */
    public const WINDOW_SECONDS = 1800;

    /** A link lives 30 to 60 minutes: until the end of the next window. */
    public const LIFETIME_SECONDS = 3600;

    /**
     * @var array<class-string, list<string>>
     */
    public const COLLECTIONS = [
        MedicalRecord::class => ['photos'],
        VaccinationRecord::class => ['photo'],
        Pet::class => ['deleted_photos'],
    ];

    public static function isPrivateCollection(Media $media): bool
    {
        $model = Relation::getMorphedModel($media->model_type) ?? $media->model_type;

        return in_array($media->collection_name, self::COLLECTIONS[$model] ?? [], true);
    }

    public static function isServedPrivately(Media $media): bool
    {
        return $media->disk === self::DISK && self::isPrivateCollection($media);
    }

    public static function expiresAt(?int $now = null): int
    {
        $now ??= now()->getTimestamp();

        return intdiv($now, self::WINDOW_SECONDS) * self::WINDOW_SECONDS + self::LIFETIME_SECONDS;
    }

    /**
     * @param  string  $scope  what the link opens: a media uuid (all of that
     *                         item's files) or `chat-{id}/{file}` (one chat image)
     */
    public static function signature(string $scope, int $expires): string
    {
        return hash_hmac('sha256', "private-media|{$scope}|{$expires}", self::key());
    }

    public static function hasValidSignature(string $scope, int $expires, string $signature, ?int $now = null): bool
    {
        return $expires > ($now ?? now()->getTimestamp())
            && hash_equals(self::signature($scope, $expires), $signature);
    }

    /**
     * @param  string  $relativePath  path inside the media item's directory, already URL-encoded
     */
    public static function url(Media $media, string $relativePath, ?int $now = null): string
    {
        $expires = self::expiresAt($now);
        $signature = self::signature((string) $media->uuid, $expires);

        return url("/media/{$media->uuid}/{$expires}/{$signature}/".ltrim($relativePath, '/'));
    }

    /**
     * The disk and path of one file of a private media item: its original,
     * a generated conversion, or a responsive image. Anything else, including
     * any `..`, is null.
     *
     * @return array{0: string, 1: string}|null
     */
    public static function file(string $uuid, string $path): ?array
    {
        $media = Media::query()->where('uuid', $uuid)->first();
        if ($media === null || ! self::isServedPrivately($media)) {
            return null;
        }

        $generator = PathGeneratorFactory::create($media);
        $requested = $generator->getPath($media).$path;
        if ($requested === $media->getPathRelativeToRoot()) {
            return [$media->disk, $requested];
        }

        $conversionsDisk = $media->conversions_disk ?: $media->disk;
        foreach (array_keys(array_filter($media->generated_conversions ?? [])) as $conversion) {
            if ($requested === $media->getPathRelativeToRoot((string) $conversion)) {
                return [$conversionsDisk, $requested];
            }
        }

        $responsiveDirectory = $generator->getPathForResponsiveImages($media);
        foreach ($media->responsive_images ?? [] as $set) {
            foreach ($set['urls'] ?? [] as $fileName) {
                if ($requested === $responsiveDirectory.$fileName) {
                    return [$conversionsDisk, $requested];
                }
            }
        }

        return null;
    }

    private static function key(): string
    {
        $key = (string) config('app.key');

        return str_starts_with($key, 'base64:') ? (string) base64_decode(substr($key, 7), true) : $key;
    }
}
