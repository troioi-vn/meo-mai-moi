<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\NotificationType;
use App\Models\NotificationPreference;
use App\Models\User;
use GuzzleHttp\Psr7\Response;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use NotificationChannels\Telegram\Telegram;
use Tests\TestCase;

class TelegramWebhookControllerTest extends TestCase
{
    use RefreshDatabase;

    /** @var list<array<string, mixed>> */
    private array $sentMessages = [];

    protected function setUp(): void
    {
        parent::setUp();
        config()->set('telegram.user_bot.token', 'test-token');
        config()->set('telegram.user_bot.webhook_secret_token', 'test-secret');
        $this->withHeader('X-Telegram-Bot-Api-Secret-Token', 'test-secret');
        config()->set('app.url', 'https://app.example.test');
        config()->set('app.frontend_url', 'https://app.example.test');
        Http::fake();
        $this->mock(Telegram::class, function ($mock): void {
            $mock->shouldReceive('setToken')->andReturnSelf();
            $mock->shouldReceive('sendMessage')->andReturn(new Response(200));
        });
    }

    public function test_bare_start_creates_an_account_without_a_callback_button(): void
    {
        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start',
                'chat' => ['id' => 999999, 'type' => 'private'],
                'from' => ['id' => 999999, 'first_name' => 'New'],
            ],
        ])->assertOk()->assertJson(['ok' => true]);

        $this->assertDatabaseHas('users', [
            'telegram_user_id' => 999999,
            'telegram_chat_id' => '999999',
        ]);
    }

    public function test_linking_telegram_with_token_preserves_the_settings_flow(): void
    {
        $user = User::factory()->create([
            'telegram_link_token' => 'valid-token',
            'telegram_link_token_expires_at' => now()->addMinutes(30),
        ]);
        NotificationPreference::create([
            'user_id' => $user->id,
            'notification_type' => NotificationType::PLACEMENT_REQUEST_RESPONSE->value,
            'email_enabled' => true,
            'in_app_enabled' => true,
            'telegram_enabled' => false,
        ]);

        config()->set('telegram.user_bot.username', 'testbot');
        $url = $this->actingAs($user)->postJson('/api/sign-in/request', ['provider' => 'telegram', 'action' => 'connect'])->assertOk()->json('data.url');
        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start '.str($url)->after('?start='),
                'chat' => ['id' => 123456, 'type' => 'private'],
                'from' => ['id' => 123456, 'first_name' => 'Current'],
            ],
        ])->assertOk();

        $this->assertNull($user->refresh()->telegram_user_id);
        $this->confirmTelegram();
        $user->refresh();
        $this->assertSame('123456', (string) $user->telegram_chat_id);
        $this->assertSame(123456, $user->telegram_user_id);
        $this->assertNull($user->telegram_link_token);
        $this->assertDatabaseHas('notification_preferences', [
            'user_id' => $user->id,
            'notification_type' => NotificationType::PLACEMENT_REQUEST_RESPONSE->value,
            'telegram_enabled' => false,
        ]);
    }

    public function test_mismatched_sender_cannot_claim_a_private_chat(): void
    {
        $user = User::factory()->create(['telegram_chat_id' => '777777']);
        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start',
                'chat' => ['id' => 777777, 'type' => 'private'],
                'from' => ['id' => 999999],
            ],
        ])->assertOk();
        $this->assertNull($user->refresh()->telegram_user_id);
        $this->assertSame(1, User::count());
    }

    public function test_settings_proof_requires_an_authenticated_webhook_even_after_issuing_the_link(): void
    {
        $user = User::factory()->create(['telegram_user_id' => 123456, 'password' => null]);
        config()->set('telegram.user_bot.username', 'testbot');
        $action = ['provider' => 'telegram', 'action' => 'delete'];
        $url = $this->actingAs($user)->postJson('/api/sign-in/request', $action)->assertOk()->json('data.url');

        config()->set('telegram.user_bot.webhook_secret_token', null);
        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start '.str($url)->after('?start='),
                'chat' => ['id' => 123456, 'type' => 'private'],
                'from' => ['id' => 123456, 'first_name' => 'Current'],
            ],
        ])->assertOk();
        $this->getJson('/api/sign-in/methods')->assertJsonPath('data.request.confirmation', null);
        $this->postJson('/api/sign-in/request', $action)->assertServiceUnavailable()
            ->assertJsonPath('message', __('messages.telegram.confirmation_unavailable'));
        $this->assertModelExists($user);
    }

    public function test_webhook_rejects_invalid_secret_tokens(): void
    {
        config()->set('telegram.user_bot.webhook_secret_token', 'expected-secret');

        $this->withHeader('X-Telegram-Bot-Api-Secret-Token', 'wrong-secret')
            ->postJson('/api/webhooks/telegram', [
                'message' => [
                    'text' => '/start',
                    'chat' => ['id' => 777777, 'type' => 'private'],
                    'from' => ['id' => 999999, 'first_name' => 'New'],
                ],
            ])
            ->assertForbidden()
            ->assertJson(['ok' => false]);

        $this->assertDatabaseMissing('users', ['telegram_user_id' => 999999]);
    }

    public function test_start_from_group_chat_is_ignored(): void
    {
        $this->recordTelegramMessages();

        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start',
                'chat' => ['id' => -123456, 'type' => 'group'],
                'from' => ['id' => 999999, 'first_name' => 'New'],
            ],
        ])->assertOk()->assertJson(['ok' => true]);

        $this->assertSame([], $this->sentMessages);
        $this->assertDatabaseMissing('users', ['telegram_user_id' => 999999]);
        $this->assertDatabaseMissing('users', ['telegram_chat_id' => '-123456']);
    }

    public function test_start_from_supergroup_chat_is_ignored(): void
    {
        $this->recordTelegramMessages();

        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start',
                'chat' => ['id' => -654321, 'type' => 'supergroup'],
                'from' => ['id' => 999999, 'first_name' => 'New'],
            ],
        ])->assertOk()->assertJson(['ok' => true]);

        $this->assertSame([], $this->sentMessages);
        $this->assertDatabaseMissing('users', ['telegram_user_id' => 999999]);
        $this->assertDatabaseMissing('users', ['telegram_chat_id' => '-654321']);
    }

    public function test_start_from_channel_chat_is_ignored(): void
    {
        $this->recordTelegramMessages();

        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start',
                'chat' => ['id' => -789012, 'type' => 'channel'],
                'from' => ['id' => 999999, 'first_name' => 'New'],
            ],
        ])->assertOk()->assertJson(['ok' => true]);

        $this->assertSame([], $this->sentMessages);
        $this->assertDatabaseMissing('users', ['telegram_user_id' => 999999]);
        $this->assertDatabaseMissing('users', ['telegram_chat_id' => '-789012']);
    }

    public function test_start_with_missing_chat_type_is_ignored(): void
    {
        $this->recordTelegramMessages();

        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start',
                'chat' => ['id' => 777777],
                'from' => ['id' => 999999, 'first_name' => 'New'],
            ],
        ])->assertOk()->assertJson(['ok' => true]);

        $this->assertSame([], $this->sentMessages);
        $this->assertDatabaseMissing('users', ['telegram_user_id' => 999999]);
        $this->assertDatabaseMissing('users', ['telegram_chat_id' => '777777']);
    }

    public function test_start_with_unrecognised_chat_type_is_ignored(): void
    {
        $this->recordTelegramMessages();

        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start',
                'chat' => ['id' => -111222, 'type' => 'forum'],
                'from' => ['id' => 999999, 'first_name' => 'New'],
            ],
        ])->assertOk()->assertJson(['ok' => true]);

        $this->assertSame([], $this->sentMessages);
        $this->assertDatabaseMissing('users', ['telegram_user_id' => 999999]);
        $this->assertDatabaseMissing('users', ['telegram_chat_id' => '-111222']);
    }

    public function test_settings_link_from_group_chat_is_ignored(): void
    {
        $this->recordTelegramMessages();

        $user = User::factory()->create([
            'telegram_link_token' => 'group-link-token',
            'telegram_link_token_expires_at' => now()->addMinutes(30),
        ]);

        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start group-link-token',
                'chat' => ['id' => -123456, 'type' => 'group'],
                'from' => ['id' => 999999, 'first_name' => 'Attacker'],
            ],
        ])->assertOk()->assertJson(['ok' => true]);

        $this->assertSame([], $this->sentMessages);
        $user->refresh();
        $this->assertSame('group-link-token', $user->telegram_link_token);
        $this->assertNull($user->telegram_chat_id);
        $this->assertNull($user->telegram_user_id);
        $this->assertDatabaseMissing('users', ['telegram_user_id' => 999999]);
    }

    public function test_start_from_private_chat_with_explicit_type_still_works(): void
    {
        $this->recordTelegramMessages();

        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start',
                'chat' => ['id' => 999999, 'type' => 'private'],
                'from' => ['id' => 999999, 'first_name' => 'New'],
            ],
        ])->assertOk()->assertJson(['ok' => true]);

        $this->assertNotEmpty($this->sentMessages);
        $this->assertDatabaseHas('users', [
            'telegram_user_id' => 999999,
            'telegram_chat_id' => '999999',
        ]);
    }

    private function recordTelegramMessages(): void
    {
        $this->sentMessages = [];
        $this->mock(Telegram::class, function ($mock): void {
            $mock->shouldReceive('setToken')->andReturnSelf();
            $mock->shouldReceive('sendMessage')->withArgs(function (array $params): bool {
                $this->sentMessages[] = $params;

                return true;
            });
        });
    }

    private function confirmTelegram(): void
    {
        $confirmation = $this->getJson('/api/sign-in/methods')->assertOk()->json('data.request.confirmation');
        $this->postJson('/api/sign-in/confirm', ['action' => 'connect', 'confirmation' => $confirmation])->assertNoContent();
    }
}
