<?php

declare(strict_types=1);

namespace App\Support\Media;

use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\MediaLibrary\Support\PathGenerator\DefaultPathGenerator;

/**
 * Files live under the media's random UUID, not its sequential id.
 *
 * The public bucket serves {base}/{file name} to anyone, so an id base let
 * people walk through every upload by counting. Which base a row uses is
 * stored on the row (custom property `path_scheme`), because files written
 * before this change stay at {id}/ until `media:move-to-uuid-paths` moves
 * them: the URL a row produces always matches where its files really are.
 */
class UuidPathGenerator extends DefaultPathGenerator
{
    public const PROPERTY = 'path_scheme';

    public const UUID = 'uuid';

    public static function usesUuid(Media $media): bool
    {
        return $media->getCustomProperty(self::PROPERTY) === self::UUID && filled($media->uuid);
    }

    /**
     * Marks a row that is about to be created, before Spatie writes its files.
     */
    public static function markNew(Media $media): void
    {
        if ($media->getCustomProperty(self::PROPERTY) === null) {
            $media->setCustomProperty(self::PROPERTY, self::UUID);
        }
    }

    protected function getBasePath(Media $media): string
    {
        if (! self::usesUuid($media)) {
            return parent::getBasePath($media);
        }

        $prefix = config('media-library.prefix', '');

        return $prefix !== '' ? $prefix.'/'.$media->uuid : (string) $media->uuid;
    }
}
