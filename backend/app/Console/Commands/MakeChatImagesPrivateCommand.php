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
 * Each file is copied and checked by size against the public original, the
 * message (deleted ones too) is rewritten to the bare key, and only then is
 * the public copy deleted: until then, the old URL keeps working. A re-run
 * re-checks any copy and retries any public file an earlier run left, so it
 * is safe to repeat.
 */
class MakeChatImagesPrivateCommand extends Command
{
    protected $signature = 'chat-images:make-private {--dry-run : List what would move without changing anything}';

    protected $description = 'Move chat images to the private disk behind signed links';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $moved = 0;
        $cleaned = 0;
        $failed = 0;

        $messages = ChatMessage::withTrashed()
            ->where('type', ChatMessageType::IMAGE)
            ->orderBy('id')
            ->get();

        $public = Storage::disk('public');
        $private = Storage::disk(PrivateMedia::DISK);

        foreach ($messages as $message) {
            $content = (string) $message->content;
            $needsRewrite = ! PrivateChatImage::isKey($content);
            $key = PrivateChatImage::keyFrom($content);
            if ($key === null || ! str_starts_with($key, "chat-images/{$message->chat_id}/")) {
                $this->error("message #{$message->id}: content is not a chat image of its chat; left as is");
                $failed++;

                continue;
            }
            $onPublic = $public->exists($key);
            if (! $needsRewrite && ! $onPublic) {
                continue;
            }
            $this->line("message #{$message->id}: {$key}".($needsRewrite ? '' : ' (already private; public copy left behind)'));
            if ($dryRun) {
                continue;
            }

            if ($onPublic) {
                // Copy unless an earlier run already left a matching copy.
                if (! $private->exists($key) || $private->size($key) !== $public->size($key)) {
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
            } elseif (! $private->exists($key)) {
                $this->error("message #{$message->id}: {$key} is on neither disk; left as is");
                $failed++;

                continue;
            }

            if ($needsRewrite) {
                $message->content = $key;
                $message->saveQuietly();
            }
            if ($onPublic) {
                $public->delete($key);
                if ($public->exists($key)) {
                    $this->error("message #{$message->id}: could not delete the public {$key}; re-run to retry");
                    $failed++;

                    continue;
                }
            }
            $needsRewrite ? $moved++ : $cleaned++;
        }

        $this->info($dryRun
            ? 'Dry run: nothing changed.'
            : sprintf('Moved %d message(s), cleaned up %d, %d failed.', $moved, $cleaned, $failed));

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }
}
