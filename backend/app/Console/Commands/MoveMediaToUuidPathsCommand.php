<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Media\UuidPathGenerator;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/**
 * Moves files written before UuidPathGenerator from {id}/ to {uuid}/ on their
 * own disks. Each item is copied and checked by size, the row is marked, and
 * only then is the old directory deleted: until that delete, the old
 * guessable URL keeps working. Safe to re-run.
 */
class MoveMediaToUuidPathsCommand extends Command
{
    protected $signature = 'media:move-to-uuid-paths {--dry-run : List what would move without changing anything}';

    protected $description = 'Move media files from sequential-id paths to random UUID paths';

    public function handle(UuidPathGenerator $paths): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $moved = 0;
        $failed = 0;

        $candidates = Media::query()->orderBy('id')->get()
            ->reject(fn (Media $media): bool => UuidPathGenerator::usesUuid($media));

        foreach ($candidates as $media) {
            if (blank($media->uuid)) {
                $this->error("#{$media->id}: no uuid; left in place");
                $failed++;

                continue;
            }

            $from = $paths->getPath($media);
            $marked = clone $media;
            $marked->setCustomProperty(UuidPathGenerator::PROPERTY, UuidPathGenerator::UUID);
            $to = $paths->getPath($marked);
            $disks = array_values(array_unique(array_filter([$media->disk, $media->conversions_disk])));

            $files = [];
            foreach ($disks as $disk) {
                foreach (Storage::disk($disk)->allFiles($from) as $file) {
                    $files[] = [$disk, $file];
                }
            }
            $this->line(sprintf('#%d %s/%s: %d file(s), %s -> %s', $media->id, class_basename($media->model_type), $media->collection_name, count($files), $from, $to));

            if ($dryRun) {
                continue;
            }

            foreach ($files as [$disk, $file]) {
                $storage = Storage::disk($disk);
                $target = $to.substr($file, strlen($from));
                $stream = $storage->readStream($file);
                $storage->writeStream($target, $stream);
                if (is_resource($stream)) {
                    fclose($stream);
                }
                if ($storage->size($target) !== $storage->size($file)) {
                    $this->error("#{$media->id}: copy of {$file} does not match; left at {$from}");
                    $failed++;

                    continue 2;
                }
            }

            $media->setCustomProperty(UuidPathGenerator::PROPERTY, UuidPathGenerator::UUID);
            $media->saveQuietly();
            foreach ($disks as $disk) {
                Storage::disk($disk)->deleteDirectory($from);
            }
            $moved++;
        }

        $this->info($dryRun
            ? sprintf('Dry run: %d item(s) would move.', $candidates->count())
            : sprintf('Moved %d item(s), %d failed.', $moved, $failed));

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }
}
