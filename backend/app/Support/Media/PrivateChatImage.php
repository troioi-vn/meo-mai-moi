<?php

declare(strict_types=1);

namespace App\Support\Media;

use App\Enums\ChatMessageType;
use App\Models\ChatMessage;

/**
 * Chat images are plain files, not media-library items. A message stores the
 * storage key, `chat-images/{chatId}/{uuid}.jpg`, on the private disk, and
 * the API turns it into a signed link, `/media/chat-{chatId}/{expires}/{signature}/{uuid}.jpg`,
 * while serializing a message the reader may already see. The link opens
 * that one image (the signature covers chat and file) and fits the PWA's
 * private-media cache rule. Messages written before this change still hold
 * a public URL until `chat-images:make-private` moves them.
 */
final class PrivateChatImage
{
    private const KEY = '#^chat-images/(\d+)/([0-9a-f-]{36}\.jpg)$#';

    /** Where any stored form of a chat image points: bare key or legacy public URL. */
    private const ANY_FORM = '#(?:^|/)(chat-images/\d+/[0-9a-f-]{36}\.jpg)$#';

    public static function key(int $chatId, string $file): string
    {
        return "chat-images/{$chatId}/{$file}";
    }

    public static function isKey(string $content): bool
    {
        return preg_match(self::KEY, $content) === 1;
    }

    /**
     * The storage key in a message's content, whichever form it was stored in.
     */
    public static function keyFrom(string $content): ?string
    {
        $path = parse_url($content, PHP_URL_PATH);

        return is_string($path) && preg_match(self::ANY_FORM, $path, $match) === 1 ? $match[1] : null;
    }

    public static function scope(int $chatId, string $file): string
    {
        return "chat-{$chatId}/{$file}";
    }

    /**
     * The link a reader gets: signed for a private key, unchanged for a
     * legacy public URL.
     */
    public static function displayUrl(string $content, ?int $now = null): string
    {
        if (preg_match(self::KEY, $content, $match) !== 1) {
            return $content;
        }
        [, $chatId, $file] = $match;
        $expires = PrivateMedia::expiresAt($now);
        $signature = PrivateMedia::signature(self::scope((int) $chatId, $file), $expires);

        return url("/media/chat-{$chatId}/{$expires}/{$signature}/{$file}");
    }

    /**
     * The key of a live image message in this chat, or null. Deleting the
     * message is what ends its links.
     */
    public static function liveKey(int $chatId, string $file): ?string
    {
        $key = self::key($chatId, $file);
        $live = ChatMessage::query()
            ->where('chat_id', $chatId)
            ->where('type', ChatMessageType::IMAGE)
            ->where('content', $key)
            ->exists();

        return $live ? $key : null;
    }
}
