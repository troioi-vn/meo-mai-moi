<?php

declare(strict_types=1);

namespace App\Support\Media;

use Illuminate\Support\Str;
use Spatie\MediaLibrary\Support\UrlGenerator\DefaultUrlGenerator;

/**
 * Public media keeps its storage URL; private health media gets a signed
 * /media/... URL. getUrl() covers originals and conversions, and
 * getResponsiveImagesDirectoryUrl() covers every srcset entry.
 */
class SignedPrivateMediaUrlGenerator extends DefaultUrlGenerator
{
    public function getUrl(): string
    {
        if (! PrivateMedia::isServedPrivately($this->media)) {
            return parent::getUrl();
        }

        return PrivateMedia::url($this->media, $this->relative($this->getPathRelativeToRoot()));
    }

    public function getResponsiveImagesDirectoryUrl(): string
    {
        if (! PrivateMedia::isServedPrivately($this->media)) {
            return parent::getResponsiveImagesDirectoryUrl();
        }

        $directory = $this->pathGenerator->getPathForResponsiveImages($this->media);

        return Str::finish(PrivateMedia::url($this->media, $this->relative($directory)), '/');
    }

    private function relative(string $path): string
    {
        $base = $this->pathGenerator->getPath($this->media);
        $inside = str_starts_with($path, $base) ? substr($path, strlen($base)) : $path;

        return implode('/', array_map('rawurlencode', explode('/', $inside)));
    }
}
