<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Media\PrivateMedia;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\MediaLibrary\Support\PathGenerator\PathGeneratorFactory;

/**
 * Moves media in the private collections (PrivateMedia::COLLECTIONS) off the
 * public bucket. Every file of an item is copied and checked by size, the row
 * is switched to the private disk, and only then is the public copy deleted:
 * until that delete, the old guessable URL keeps working. Safe to re-run.
 */
class MakeHealthMediaPrivateCommand extends Command
{
    protected $signature = 'media:make-private {--dry-run : List what would move without changing anything}';

    protected $description = 'Move health media (medical, vaccination, deleted pet photos) to the private disk';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $moved = 0;
        $failed = 0;

        $candidates = Media::query()
            ->where('disk', '!=', PrivateMedia::DISK)
            ->orderBy('id')
            ->get()
            ->filter(fn (Media $media): bool => PrivateMedia::isPrivateCollection($media));

        foreach ($candidates as $media) {
            $from = Storage::disk($media->disk);
            $directory = PathGeneratorFactory::create($media)->getPath($media);
            $files = $from->allFiles($directory);
            $this->line(sprintf('#%d %s/%s: %d file(s) on %s', $media->id, class_basename($media->model_type), $media->collection_name, count($files), $media->disk));

            if ($dryRun) {
                continue;
            }

            $to = Storage::disk(PrivateMedia::DISK);
            foreach ($files as $file) {
                $stream = $from->readStream($file);
                $to->writeStream($file, $stream);
                if (is_resource($stream)) {
                    fclose($stream);
                }
                if ($to->size($file) !== $from->size($file)) {
                    $this->error("#{$media->id}: copy of {$file} does not match; left on {$media->disk}");
                    $failed++;

                    continue 2;
                }
            }

            $publicDisk = $media->disk;
            $media->disk = PrivateMedia::DISK;
            $media->conversions_disk = PrivateMedia::DISK;
            $media->saveQuietly();
            $from = Storage::disk($publicDisk);
            $from->deleteDirectory($directory);
            $moved++;
        }

        $this->info($dryRun
            ? sprintf('Dry run: %d item(s) would move.', $candidates->count())
            : sprintf('Moved %d item(s), %d failed.', $moved, $failed));

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }
}
