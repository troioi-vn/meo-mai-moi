<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\ChatUserRole;
use App\Enums\NotificationType;
use App\Models\Chat;
use App\Models\ChatMessage;
use App\Models\NotificationPreference;
use App\Models\User;
use App\Services\NotificationService;
use App\Services\TelegramAccountService;
use Database\Seeders\RolesAndPermissionsSeeder;
use GuzzleHttp\Psr7\Response;
use Mockery\MockInterface;
use NotificationChannels\Telegram\Telegram;
use Tests\TestCase;

class TelegramNotificationDeliveryTest extends TestCase
{
    private MockInterface $telegram;

    protected function setUp(): void
    {
        parent::setUp();

        config()->set('telegram.user_bot.token', 'test-token');
        $this->telegram = $this->mock(Telegram::class);
        $this->telegram->shouldReceive('setToken')->andReturnSelf();
        $this->telegram->shouldReceive('sendMessage')->andReturn(new Response(200));
    }

    public function test_a_unique_legacy_private_chat_can_receive_a_digest_until_disconnect(): void
    {
        $user = User::factory()->create(['telegram_chat_id' => '123']);
        $this->assertTrue($this->sendDigest($user));
        $this->assertTrue(app(TelegramAccountService::class)->disconnect($user));

        // The command can still hold the original model after the database changes.
        $this->assertSame('123', $user->telegram_chat_id);
        $this->assertFalse($this->sendDigest($user));
        $this->telegram->shouldHaveReceived('sendMessage')->once();
    }

    public function test_a_stale_linked_user_cannot_receive_alerts_after_disconnect(): void
    {
        $user = User::factory()->create(['telegram_user_id' => 123, 'telegram_chat_id' => '123']);
        $this->assertTrue(app(TelegramAccountService::class)->disconnect($user));
        $this->assertNull($user->routeNotificationFor('telegram'));
        $this->assertFalse($this->sendDigest($user));
        $this->telegram->shouldNotHaveReceived('sendMessage');
    }

    public function test_group_chats_mismatched_ids_and_malformed_destinations_never_receive_alerts(): void
    {
        foreach ([
            [123, '-100123'],
            [789, '456'],
            [null, '0'],
            [null, '123abc'],
            [null, '0123'],
            [null, null],
        ] as [$id, $chat]) {
            $user = User::factory()->create(['telegram_user_id' => $id, 'telegram_chat_id' => $chat]);
            $this->assertFalse($this->sendDigest($user));
        }
        $this->telegram->shouldNotHaveReceived('sendMessage');
    }

    public function test_competing_private_claims_block_both_recipients(): void
    {
        $owner = User::factory()->create(['telegram_user_id' => 123, 'telegram_chat_id' => '123']);
        $other = User::factory()->create(['telegram_chat_id' => '123']);
        $this->assertFalse($this->sendDigest($owner));
        $this->assertFalse($this->sendDigest($other));

        $owner->update(['telegram_chat_id' => null]);
        $this->assertFalse($this->sendDigest($other));
        $this->telegram->shouldNotHaveReceived('sendMessage');
    }

    public function test_a_placeholder_blocks_ambiguous_chat_only_delivery_but_not_a_confirmed_id(): void
    {
        User::factory()->create(['email' => 'telegram_123@telegram.meo-mai-moi.local', 'password' => null]);
        $recipient = User::factory()->create(['telegram_chat_id' => '123']);
        $this->assertFalse($this->sendDigest($recipient));
        $recipient->update(['telegram_user_id' => 123]);
        $this->assertTrue($this->sendDigest($recipient));
        $this->telegram->shouldHaveReceived('sendMessage')->once();
    }

    public function test_the_digest_command_and_manual_test_cannot_send_to_a_revoked_chat(): void
    {
        $this->seed(RolesAndPermissionsSeeder::class);
        $owner = User::factory()->create(['telegram_user_id' => 123]);
        $recipient = User::factory()->create(['telegram_chat_id' => '123']);
        $recipient->assignRole('admin');
        $this->assertTrue(app(TelegramAccountService::class)->disconnect($owner));

        $chat = Chat::factory()->create();
        $chat->participants()->attach([$recipient->id, $owner->id], ['role' => ChatUserRole::MEMBER, 'joined_at' => now()]);
        ChatMessage::factory()->create(['chat_id' => $chat->id, 'sender_id' => $owner->id]);
        NotificationPreference::updatePreference($recipient, NotificationType::CHAT_DIGEST->value, false, false, true);

        $this->artisan('chat:send-digest-emails')->assertSuccessful()
            ->expectsOutputToContain('Sent 0 chat digest notification(s).');
        $this->assertNull($chat->chatUsers()->where('user_id', $recipient->id)->firstOrFail()->last_email_digest_at);
        $this->actingAs($recipient)->postJson('/api/telegram/test-notification')->assertUnprocessable();
        $this->telegram->shouldNotHaveReceived('sendMessage');
    }

    private function sendDigest(User $user): bool
    {
        return app(NotificationService::class)->sendTelegram($user, NotificationType::CHAT_DIGEST->value, ['title' => 'Digest']);
    }
}
