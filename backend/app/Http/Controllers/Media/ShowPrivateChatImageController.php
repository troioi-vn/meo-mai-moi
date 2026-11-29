<?php

declare(strict_types=1);

namespace App\Http\Controllers\Media;

use App\Enums\ChatMessageType;
use App\Http\Controllers\Controller;
use App\Models\ChatMessage;
use App\Support\Media\PrivateChatImage;
use App\Support\Media\PrivateMedia;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

/**
 * Streams one private chat image to whoever holds a valid signed link. The
 * signature covers this chat and this file, and the image must still belong
 * to a live message, so deleting the message ends its links at once.
 */
class ShowPrivateChatImageController extends Controller
{
    public function __invoke(string $chat, string $expires, string $signature, string $file): Response
    {
        $chatId = (int) $chat;
        $expiresAt = (int) $expires;

        // Plain status responses: this route runs without a session, which
        // Laravel's HTML error pages need.
        if (! PrivateMedia::hasValidSignature(PrivateChatImage::scope($chatId, $file), $expiresAt, $signature)) {
            return response('', 403, ['Cache-Control' => 'no-store']);
        }

        $key = PrivateChatImage::key($chatId, $file);
        $live = ChatMessage::query()
            ->where('chat_id', $chatId)
            ->where('type', ChatMessageType::IMAGE)
            ->where('content', $key)
            ->exists();
        if (! $live || ! Storage::disk(PrivateMedia::DISK)->exists($key)) {
            return response('', 404, ['Cache-Control' => 'no-store']);
        }

        $maxAge = max(0, $expiresAt - now()->getTimestamp());

        return Storage::disk(PrivateMedia::DISK)->response($key, $file, [
            'Content-Type' => 'image/jpeg',
            'Cache-Control' => "private, max-age={$maxAge}",
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox",
            'X-Content-Type-Options' => 'nosniff',
            'Referrer-Policy' => 'no-referrer',
        ], 'inline');
    }
}
