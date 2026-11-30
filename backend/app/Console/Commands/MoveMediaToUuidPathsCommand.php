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
 * guessable URL keeps working. A re-run retries any old directory a crashed
 * or failed run left behind, so it is safe to repeat.
 */
class MoveMediaToUuidPathsCommand extends Command
{
    protected $signature = 'media:move-to-uuid-paths {--dry-run : List what would move without changing anything}';

    protected $description = 'Move media files from sequential-id paths to random UUID paths';

    public function handle(UuidPathGenerator $paths): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $moved = 0;
        $cleaned = 0;
        $failed = 0;

        foreach (Media::query()->orderBy('id')->get() as $media) {
            if (blank($media->uuid)) {
                $this->error("#{$media->id}: no uuid; left in place");
                $failed++;

                continue;
            }

            $needsMove = ! UuidPathGenerator::usesUuid($media);
            $legacy = clone $media;
            $legacy->forgetCustomProperty(UuidPathGenerator::PROPERTY);
            $from = $paths->getPath($legacy);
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
            if (! $needsMove && $files === []) {
                continue;
            }
            $this->line(sprintf(
                '#%d %s/%s: %d file(s), %s -> %s%s',
                $media->id,
                class_basename($media->model_type),
                $media->collection_name,
                count($files),
                $from,
                $to,
                $needsMove ? '' : ' (already moved; old directory left behind)',
            ));

            if ($dryRun) {
                continue;
            }

            if ($needsMove) {
                if (! $this->copy($media->id, $files, $from, $to)) {
                    $failed++;

                    continue;
                }
                $media->setCustomProperty(UuidPathGenerator::PROPERTY, UuidPathGenerator::UUID);
                $media->saveQuietly();
            }

            $left = 0;
            foreach ($disks as $disk) {
                Storage::disk($disk)->deleteDirectory($from);
                $left += count(Storage::disk($disk)->allFiles($from));
            }
            if ($left > 0) {
                $this->error("#{$media->id}: could not delete {$from}; re-run to retry");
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
     * failed attempt left at the target.
     *
     * @param  list<array{0: string, 1: string}>  $files
     */
    private function copy(int $mediaId, array $files, string $from, string $to): bool
    {
        foreach ($files as [$disk, $file]) {
            $storage = Storage::disk($disk);
            $target = $to.substr($file, strlen($from));
            $stream = $storage->readStream($file);
            $storage->writeStream($target, $stream);
            if (is_resource($stream)) {
                fclose($stream);
            }
            if ($storage->size($target) !== $storage->size($file)) {
                $this->error("#{$mediaId}: copy of {$file} does not match; left at {$from}");

                return false;
            }
        }

        return true;
    }
}
