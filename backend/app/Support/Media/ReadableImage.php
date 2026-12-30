<?php

declare(strict_types=1);

namespace App\Support\Media;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Http\UploadedFile;
use RuntimeException;

/**
 * Refuses, before anything is saved, an image the media library would refuse
 * later. Needed only where a request changes other data before storing it.
 */
final class ReadableImage implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $bytes = $value instanceof UploadedFile ? $value->getContent() : '';
        if (! ImageMetadata::supports($bytes)) {
            // Other rules decide which types are allowed.
            return;
        }

        try {
            new ImageMetadata($bytes);
        } catch (RuntimeException) {
            $fail('validation.image')->translate();
        }
    }
}
