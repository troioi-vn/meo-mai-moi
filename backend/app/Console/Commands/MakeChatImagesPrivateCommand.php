<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Enums\ChatMessageType;
use App\Models\ChatMessage;
use App\Support\Media\PrivateChatImage;
use App\Support\Media\PrivateMedia;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/**
 * Moves chat images stored before PrivateChatImage off the public disk.
 * Each file is copied and checked by size, the message (deleted ones too) is
 * rewritten to the bare key, and only then is the public copy deleted: until
 * then, the old URL keeps working. Safe to re-run.
 */
class MakeChatImagesPrivateCommand extends Command
{
    protected $signature = 'chat-images:make-private {--dry-run : List what would move without changing anything}';

    protected $description = 'Move chat images to the private disk behind signed links';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $moved = 0;
        $failed = 0;

        $messages = ChatMessage::withTrashed()
            ->where('type', ChatMessageType::IMAGE)
            ->orderBy('id')
            ->get()
            ->reject(fn (ChatMessage $message): bool => PrivateChatImage::isKey((string) $message->content));

        $public = Storage::disk('public');
        $private = Storage::disk(PrivateMedia::DISK);

        foreach ($messages as $message) {
            $key = PrivateChatImage::keyFrom((string) $message->content);
            if ($key === null || ! str_starts_with($key, "chat-images/{$message->chat_id}/")) {
                $this->error("message #{$message->id}: content is not a chat image of its chat; left as is");
                $failed++;

                continue;
            }
            $this->line("message #{$message->id}: {$key}");
            if ($dryRun) {
                continue;
            }

            if (! $private->exists($key)) {
                if (! $public->exists($key)) {
                    $this->error("message #{$message->id}: {$key} is on neither disk; left as is");
                    $failed++;

                    continue;
                }
                $stream = $public->readStream($key);
                $private->writeStream($key, $stream);
                if (is_resource($stream)) {
                    fclose($stream);
                }
                if ($private->size($key) !== $public->size($key)) {
                    $this->error("message #{$message->id}: copy of {$key} does not match; left public");
                    $failed++;

                    continue;
                }
            }

            $message->content = $key;
            $message->saveQuietly();
            $public->delete($key);
            $moved++;
        }

        $this->info($dryRun
            ? sprintf('Dry run: %d message(s) would move.', $messages->count())
            : sprintf('Moved %d message(s), %d failed.', $moved, $failed));

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }
}
