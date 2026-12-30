<?php

declare(strict_types=1);

namespace App\Support\Media;

use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Spatie\MediaLibrary\MediaCollections\FileAdder;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\MediaLibrary\Support\RemoteFile;
use Throwable;

/**
 * Strips image metadata before the media library stores a file.
 *
 * Bound over Spatie's FileAdder, which every addMedia*() call and Media::copy()
 * go through, so a new upload path is covered without doing anything. Files
 * that are not images (receipt PDFs) pass through unchanged.
 */
class MetadataStrippingFileAdder extends FileAdder
{
    public function toMediaCollection(string $collectionName = 'default', string $diskName = ''): Media
    {
        $remote = $this->file instanceof RemoteFile ? $this->file : null;
        $bytes = $this->imageBytes($remote);
        if ($bytes === null) {
            return parent::toMediaCollection($collectionName, $diskName);
        }

        try {
            $stripped = (new ImageMetadata($bytes))->stripped;
        } catch (RuntimeException) {
            throw ValidationException::withMessages([
                'file' => __('validation.image', ['attribute' => 'file']),
            ]);
        }

        // Never touch the caller's file: the library gets a copy and deletes it.
        $source = $this->pathToFile;
        $deletesSource = ! $this->preserveOriginal;
        $copy = (string) tempnam(sys_get_temp_dir(), 'media-');

        try {
            if (file_put_contents($copy, $stripped) !== strlen($stripped)) {
                throw new RuntimeException('Could not write the temporary upload copy.');
            }
            $this->file = $this->pathToFile = $copy;
            $this->preserveOriginal = false;
            $media = parent::toMediaCollection($collectionName, $diskName);
        } catch (Throwable $exception) {
            @unlink($copy);

            throw $exception;
        }

        if ($deletesSource) {
            $remote === null ? @unlink($source) : Storage::disk($remote->getDisk())->delete($source);
        }

        return $media;
    }

    /**
     * The file's contents, or null when the parent should handle it as is:
     * not an image, missing, or over the size limit, which it reports itself.
     */
    private function imageBytes(?RemoteFile $remote): ?string
    {
        $limit = (int) config('media-library.max_file_size');

        if ($remote !== null) {
            $disk = Storage::disk($remote->getDisk());
            $bytes = $disk->exists($this->pathToFile) && $disk->size($this->pathToFile) <= $limit
                ? $disk->get($this->pathToFile)
                : null;
        } else {
            $bytes = is_file($this->pathToFile) && filesize($this->pathToFile) <= $limit
                ? file_get_contents($this->pathToFile)
                : null;
        }

        return is_string($bytes) && ImageMetadata::supports($bytes) ? $bytes : null;
    }
}
