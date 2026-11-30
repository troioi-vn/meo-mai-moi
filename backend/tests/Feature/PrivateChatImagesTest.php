<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\ChatMessageType;
use App\Enums\ChatUserRole;
use App\Models\Chat;
use App\Models\ChatMessage;
use App\Models\User;
use App\Services\UserStorageUsageService;
use App\Support\Media\PrivateChatImage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Testing\File;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PrivateChatImagesTest extends TestCase
{
    use RefreshDatabase;

    private User $sender;

    private User $reader;

    private Chat $chat;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Storage::fake('private');
        $this->sender = User::factory()->create();
        $this->reader = User::factory()->create();
        $this->chat = Chat::factory()->create();
        $this->chat->participants()->attach([
            $this->sender->id => ['role' => ChatUserRole::MEMBER, 'joined_at' => now()],
            $this->reader->id => ['role' => ChatUserRole::MEMBER, 'joined_at' => now()],
        ]);
    }

    public function test_an_image_is_stored_privately_and_readers_get_a_signed_link(): void
    {
        $message = $this->sendImage();

        $this->assertTrue(PrivateChatImage::isKey($message->content));
        Storage::disk('private')->assertExists($message->content);
        $this->assertSame([], Storage::disk('public')->allFiles());

        Sanctum::actingAs($this->reader);
        $url = (string) $this->getJson("/api/msg/chats/{$this->chat->id}/messages")->json('data.data.0.content');
        $this->assertMatchesRegularExpression(
            '#^'.preg_quote(url("/media/chat-{$this->chat->id}"), '#').'/\d+/[0-9a-f]{64}/[0-9a-f-]{36}\.jpg$#',
            $url,
        );

        $response = $this->get($url)->assertOk();
        $this->assertSame(Storage::disk('private')->get($message->content), $response->streamedContent());
        $this->assertSame('image/jpeg', $response->headers->get('Content-Type'));
        $this->assertStringContainsString('private', (string) $response->headers->get('Cache-Control'));
        $this->assertStringContainsString('sandbox', (string) $response->headers->get('Content-Security-Policy'));
        $this->assertSame([], $response->headers->getCookies());
    }

    public function test_a_link_opens_only_its_own_image_and_dies_with_the_message(): void
    {
        $first = $this->sendImage();
        $second = $this->sendImage();
        $url = PrivateChatImage::displayUrl($first->content);
        $otherFile = basename($second->content);

        $this->get(preg_replace('#[0-9a-f-]{36}\.jpg$#', $otherFile, $url))->assertForbidden();
        $this->get(preg_replace('#/chat-\d+/#', '/chat-'.($this->chat->id + 1).'/', $url))->assertForbidden();

        $this->get($url)->assertOk();
        $first->delete();
        $this->get($url)->assertNotFound();
    }

    public function test_an_expired_link_is_refused(): void
    {
        $message = $this->sendImage();
        $url = PrivateChatImage::displayUrl($message->content);
        preg_match('#/(\d+)/[0-9a-f]{64}/#', $url, $match);

        $this->travelTo(now()->setTimestamp((int) $match[1] + 1));

        $this->get($url)->assertForbidden();
    }

    public function test_the_chat_list_preview_and_text_messages(): void
    {
        $this->sendImage();
        Sanctum::actingAs($this->reader);

        $preview = (string) $this->getJson('/api/msg/chats')->json('data.0.latest_message.content');
        $this->assertStringContainsString("/media/chat-{$this->chat->id}/", $preview);

        $text = ChatMessage::query()->create([
            'chat_id' => $this->chat->id,
            'sender_id' => $this->sender->id,
            'type' => ChatMessageType::TEXT,
            'content' => 'chat-images/1/00000000-0000-4000-8000-000000000000.jpg',
        ]);
        $this->assertSame($text->content, $text->displayContent());
    }

    public function test_the_command_moves_legacy_public_images_and_rewrites_their_messages(): void
    {
        $file = '11111111-2222-4333-8444-555555555555.jpg';
        $key = PrivateChatImage::key($this->chat->id, $file);
        Storage::disk('public')->put($key, 'legacy-jpeg');
        $old = ChatMessage::query()->create([
            'chat_id' => $this->chat->id,
            'sender_id' => $this->sender->id,
            'type' => ChatMessageType::IMAGE,
            'content' => "/storage/{$key}",
        ]);
        Storage::disk('public')->put(PrivateChatImage::key($this->chat->id, 'aaaaaaaa-2222-4333-8444-555555555555.jpg'), 'host-jpeg');
        $hosted = ChatMessage::query()->create([
            'chat_id' => $this->chat->id,
            'sender_id' => $this->sender->id,
            'type' => ChatMessageType::IMAGE,
            'content' => 'https://storage.example.test/'.PrivateChatImage::key($this->chat->id, 'aaaaaaaa-2222-4333-8444-555555555555.jpg'),
        ]);
        $hosted->delete();

        $this->assertSame("/storage/{$key}", $old->displayContent());

        $this->artisan('chat-images:make-private', ['--dry-run' => true])->assertSuccessful();
        $this->assertSame("/storage/{$key}", $old->fresh()->content);

        $this->artisan('chat-images:make-private')->expectsOutputToContain('Moved 2 message(s), cleaned up 0, 0 failed')->assertSuccessful();

        $this->assertSame($key, $old->fresh()->content);
        $this->assertTrue(PrivateChatImage::isKey((string) ChatMessage::withTrashed()->find($hosted->id)?->content));
        Storage::disk('private')->assertExists($key);
        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->get(PrivateChatImage::displayUrl($key))->assertOk();

        $this->artisan('chat-images:make-private')->expectsOutputToContain('Moved 0 message(s), cleaned up 0')->assertSuccessful();
    }

    public function test_a_rerun_replaces_a_bad_copy_and_retries_a_leftover_public_file(): void
    {
        $file = '22222222-2222-4333-8444-555555555555.jpg';
        $key = PrivateChatImage::key($this->chat->id, $file);
        Storage::disk('public')->put($key, 'good-jpeg');
        Storage::disk('private')->put($key, 'bad');
        $legacy = ChatMessage::query()->create([
            'chat_id' => $this->chat->id,
            'sender_id' => $this->sender->id,
            'type' => ChatMessageType::IMAGE,
            'content' => "/storage/{$key}",
        ]);
        $leftKey = PrivateChatImage::key($this->chat->id, '33333333-2222-4333-8444-555555555555.jpg');
        Storage::disk('public')->put($leftKey, 'left-jpeg');
        Storage::disk('private')->put($leftKey, 'left-jpeg');
        ChatMessage::query()->create([
            'chat_id' => $this->chat->id,
            'sender_id' => $this->sender->id,
            'type' => ChatMessageType::IMAGE,
            'content' => $leftKey,
        ]);

        $this->artisan('chat-images:make-private')->expectsOutputToContain('Moved 1 message(s), cleaned up 1, 0 failed')->assertSuccessful();

        $this->assertSame($key, $legacy->fresh()->content);
        $this->assertSame('good-jpeg', Storage::disk('private')->get($key));
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_the_command_leaves_a_foreign_path_alone(): void
    {
        ChatMessage::query()->create([
            'chat_id' => $this->chat->id,
            'sender_id' => $this->sender->id,
            'type' => ChatMessageType::IMAGE,
            'content' => '/storage/chat-images/999/11111111-2222-4333-8444-555555555555.jpg',
        ]);

        $this->artisan('chat-images:make-private')->assertFailed();
    }

    public function test_private_chat_images_still_count_toward_the_senders_storage(): void
    {
        $message = $this->sendImage();

        $used = app(UserStorageUsageService::class)->calculatePhotoStorageUsedBytes($this->sender);

        $this->assertSame(Storage::disk('private')->size($message->content), $used);
    }

    private function sendImage(): ChatMessage
    {
        Sanctum::actingAs($this->sender);
        $id = $this->postJson("/api/msg/chats/{$this->chat->id}/messages", [
            'type' => 'image',
            'image' => File::image('photo.jpg', 40, 30),
        ])->assertCreated()->json('data.id');

        return ChatMessage::query()->findOrFail($id);
    }
}
