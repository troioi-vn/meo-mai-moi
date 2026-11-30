<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Media\PrivateMedia;
use Illuminate\Console\Command;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Facades\Storage;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\MediaLibrary\Support\PathGenerator\PathGeneratorFactory;

/**
 * Moves media in the private collections (PrivateMedia::COLLECTIONS) off the
 * public bucket. Every file of an item is copied and checked by size, the row
 * is switched to the private disk, and only then is the public copy deleted:
 * until that delete, the old guessable URL keeps working. A re-run retries any
 * public copy a crashed or failed run left behind, so it is safe to repeat.
 */
class MakeHealthMediaPrivateCommand extends Command
{
    /** Where health media lived before it went private. */
    private const LEGACY_DISK = 'public';

    protected $signature = 'media:make-private {--dry-run : List what would move without changing anything}';

    protected $description = 'Move health media (medical, vaccination, deleted pet photos) to the private disk';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $moved = 0;
        $cleaned = 0;
        $failed = 0;

        $items = Media::query()
            ->orderBy('id')
            ->get()
            ->filter(fn (Media $media): bool => PrivateMedia::isPrivateCollection($media));

        foreach ($items as $media) {
            $directory = PathGeneratorFactory::create($media)->getPath($media);
            $sourceDisk = $media->disk === PrivateMedia::DISK ? self::LEGACY_DISK : $media->disk;
            $source = Storage::disk($sourceDisk);
            $files = $source->allFiles($directory);
            $needsMove = $media->disk !== PrivateMedia::DISK;
            if (! $needsMove && $files === []) {
                continue;
            }

            $this->line(sprintf(
                '#%d %s/%s: %d file(s) on %s%s',
                $media->id,
                class_basename($media->model_type),
                $media->collection_name,
                count($files),
                $sourceDisk,
                $needsMove ? '' : ' (already private; public copy left behind)',
            ));
            if ($dryRun) {
                continue;
            }

            if ($needsMove) {
                if (! $this->copy($source, $files, $media->id)) {
                    $failed++;

                    continue;
                }
                $media->disk = PrivateMedia::DISK;
                $media->conversions_disk = PrivateMedia::DISK;
                $media->saveQuietly();
            }

            $source->deleteDirectory($directory);
            if ($source->allFiles($directory) !== []) {
                $this->error("#{$media->id}: could not delete the public copy in {$directory}; re-run to retry");
                $failed++;

                continue;
            }
            $needsMove ? $moved++ : $cleaned++;
        }

        $this->info($dryRun
            ? 'Dry run: nothing changed.'
            : sprintf('Moved %d item(s), cleaned up %d, %d failed.', $moved, $cleaned, $failed));

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }

    /**
     * Copies every file and checks it by size, overwriting whatever an earlier
     * failed attempt left on the private disk.
     *
     * @param  list<string>  $files
     */
    private function copy(Filesystem $from, array $files, int $mediaId): bool
    {
        $to = Storage::disk(PrivateMedia::DISK);
        foreach ($files as $file) {
            $stream = $from->readStream($file);
            $to->writeStream($file, $stream);
            if (is_resource($stream)) {
                fclose($stream);
            }
            if ($to->size($file) !== $from->size($file)) {
                $this->error("#{$mediaId}: copy of {$file} does not match; left on the public disk");

                return false;
            }
        }

        return true;
    }
}
