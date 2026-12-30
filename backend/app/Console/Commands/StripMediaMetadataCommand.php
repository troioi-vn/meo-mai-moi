<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Media\ImageMetadata;
use App\Support\Media\PrivateMedia;
use GdImage;
use Illuminate\Console\Command;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use League\Flysystem\Local\LocalFilesystemAdapter;
use RuntimeException;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Throwable;

/**
 * Strips metadata from images stored before uploads were stripped on the way in.
 *
 * It walks the files on the media disks, not the rows, so conversions, chat
 * images and files no row points at are covered too. A file is replaced only
 * after the stripped version decodes to the same pixels (of an animation, its
 * first frame), and in one step: a
 * rename on a local disk, a single PUT on S3. An interrupted run therefore
 * leaves every file either old or done, and a re-run skips what is done.
 */
class StripMediaMetadataCommand extends Command
{
    /** On local disks, next to the media so that a rename stays on one filesystem. */
    private const TEMPORARY_DIRECTORY = '.strip-metadata';

    /** Decoding needs about 4 bytes a pixel, so this stays under the memory limit set below. */
    private const MAX_PIXELS = 100_000_000;

    protected $signature = 'media:strip-metadata {--dry-run : Count affected images without changing them}';

    protected $description = 'Remove embedded metadata from stored images without re-encoding them';

    public function handle(): int
    {
        ini_set('memory_limit', '1G');
        $dryRun = (bool) $this->option('dry-run');
        $originals = $this->originals();
        $rows = [];
        $failed = 0;

        foreach ($this->disks() as $diskName) {
            $counts = ['images' => 0, 'dirty' => 0, 'location' => 0, 'stripped' => 0, 'gone' => 0, 'failed' => 0, 'other' => 0];

            $disk = Storage::disk($diskName);
            if (! $dryRun && $this->isLocal($disk)) {
                // Left by a run that was killed between writing and renaming.
                $disk->deleteDirectory(self::TEMPORARY_DIRECTORY);
            }

            foreach ($disk->allFiles() as $path) {
                try {
                    $this->process($diskName, $path, $originals["{$diskName}:{$path}"] ?? null, $dryRun, $counts);
                } catch (Throwable $exception) {
                    $counts['failed']++;
                    $this->error("{$diskName}: {$path} left unchanged: {$exception->getMessage()}");
                }
            }

            $rows[] = [$diskName, ...array_values($counts)];
            $failed += $counts['failed'];
        }

        $this->table(
            ['Disk', 'Images', 'With metadata', 'With location tags', 'Stripped', 'Deleted meanwhile', 'Failed', 'Not images (skipped)'],
            $rows,
        );
        $this->info($dryRun ? 'Dry run: nothing changed.' : 'Done. Re-run to retry failures.');

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }

    /**
     * @param  array<string, int>  $counts
     */
    private function process(string $diskName, string $path, ?int $mediaId, bool $dryRun, array &$counts): void
    {
        $disk = Storage::disk($diskName);
        $bytes = $this->readImage($disk, $path);
        if ($bytes === null) {
            $counts['other']++;

            return;
        }

        $counts['images']++;
        $image = new ImageMetadata($bytes);
        $isDirty = $image->stripped !== $bytes;
        if ($isDirty) {
            $counts['dirty']++;
            $counts['location'] += $image->hadLocation ? 1 : 0;
        }
        if ($dryRun) {
            return;
        }

        if ($isDirty) {
            $this->assertSamePicture($bytes, $image->stripped);
            $written = $this->replace($diskName, $path, $image->stripped, $mediaId);
            $counts[$written ? 'stripped' : 'gone']++;
        } elseif ($mediaId !== null) {
            // An earlier run may have stopped between the file and its row.
            $media = Media::query()->find($mediaId);
            if ($media !== null && $media->size !== strlen($bytes)) {
                $this->updateRow($media, strlen($bytes));
            }
        }
    }

    private function readImage(Filesystem $disk, string $path): ?string
    {
        $stream = $disk->readStream($path);
        if (! is_resource($stream)) {
            throw new RuntimeException('could not be read');
        }

        try {
            $head = (string) stream_get_contents($stream, 12);

            return ImageMetadata::supports($head) ? $head.stream_get_contents($stream) : null;
        } finally {
            fclose($stream);
        }
    }

    /**
     * The row lock keeps a photo someone deletes at the same moment from being
     * written back: the delete either waits for us or has already won.
     */
    private function replace(string $diskName, string $path, string $bytes, ?int $mediaId): bool
    {
        return DB::transaction(function () use ($diskName, $path, $bytes, $mediaId): bool {
            $media = $mediaId === null ? null : Media::query()->lockForUpdate()->find($mediaId);
            if ($mediaId !== null && $media === null) {
                return false;
            }
            if (! Storage::disk($diskName)->exists($path)) {
                return false;
            }

            $this->write(Storage::disk($diskName), $path, $bytes);
            if ($media !== null) {
                $this->updateRow($media, strlen($bytes));
            }

            return true;
        });
    }

    private function write(FilesystemAdapter $disk, string $path, string $bytes): void
    {
        if (! $this->isLocal($disk)) {
            $options = ['ContentType' => $disk->mimeType($path), ...config('media-library.remote.extra_headers', [])];
            if (! $disk->put($path, $bytes, $options)) {
                throw new RuntimeException('could not be written');
            }

            return;
        }

        $temporary = self::TEMPORARY_DIRECTORY.'/'.sha1($path);
        try {
            if (! $disk->put($temporary, $bytes) || $disk->size($temporary) !== strlen($bytes) || ! $disk->move($temporary, $path)) {
                throw new RuntimeException('could not be written');
            }
        } finally {
            $disk->deleteDirectory(self::TEMPORARY_DIRECTORY);
        }
    }

    private function isLocal(FilesystemAdapter $disk): bool
    {
        return $disk->getAdapter() instanceof LocalFilesystemAdapter;
    }

    /**
     * updated_at versions public URLs (?v=), so moving it, even when the size
     * stays the same, makes browsers stop using the copy they cached.
     */
    private function updateRow(Media $media, int $size): void
    {
        $media->size = $size;
        $media->setUpdatedAt(now());
        $media->saveQuietly();
    }

    private function assertSamePicture(string $before, string $after): void
    {
        $size = getimagesizefromstring($before);
        if ($size === false || $size[0] * $size[1] > self::MAX_PIXELS) {
            throw new RuntimeException('too large or damaged to verify');
        }
        if ($this->pixelHash($before) !== $this->pixelHash($after)) {
            throw new RuntimeException('the stripped version does not look the same');
        }
    }

    private function pixelHash(string $bytes): string
    {
        $image = @imagecreatefromstring($bytes);
        if (! $image instanceof GdImage) {
            throw new RuntimeException('could not be decoded');
        }
        imagesavealpha($image, true);

        $hash = hash_init('xxh128');
        ob_start(function (string $chunk) use ($hash): string {
            hash_update($hash, $chunk);

            return '';
        }, 1 << 20);
        imagepng($image, null, 0, PNG_NO_FILTER);
        ob_end_clean();

        return hash_final($hash);
    }

    /**
     * @return list<string>
     */
    private function disks(): array
    {
        return Media::query()->distinct()->pluck('disk')
            ->merge(Media::query()->distinct()->pluck('conversions_disk'))
            ->merge(['public', PrivateMedia::DISK])
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Row ids by "disk:path" of the original file.
     *
     * @return array<string, int>
     */
    private function originals(): array
    {
        $ids = [];
        foreach (Media::query()->lazyById() as $media) {
            $ids["{$media->disk}:{$media->getPathRelativeToRoot()}"] = (int) $media->id;
        }

        return $ids;
    }
}
