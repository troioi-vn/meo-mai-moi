<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\NotificationType;
use App\Models\NotificationPreference;
use App\Models\Settings;
use App\Models\User;
use App\Services\Telegram\TelegramLoginLinkService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use NotificationChannels\Telegram\Telegram;
use Tests\TestCase;

class TelegramLoginHandshakeTest extends TestCase
{
    use RefreshDatabase;

    /** @var list<array<string, mixed>> */
    private array $messages = [];

    protected function setUp(): void
    {
        parent::setUp();

        config()->set('telegram.user_bot.username', 'meo_test_bot');
        config()->set('telegram.user_bot.token', 'test-token');
        config()->set('app.url', 'https://app.example.test');
        config()->set('app.frontend_url', 'https://app.example.test');
        Http::fake();

        $this->mock(Telegram::class, function ($mock): void {
            $mock->shouldReceive('setToken')->andReturnSelf();
            $mock->shouldReceive('sendMessage')->withArgs(function (array $params): bool {
                $this->messages[] = $params;

                return true;
            });
        });
    }

    public function test_new_telegram_user_is_created_and_receives_two_login_options(): void
    {
        $response = $this->postJson('/api/auth/telegram/handshake', [
            'locale' => 'vi',
            'redirect_path' => '/account/pets',
        ])->assertOk();

        $nonce = $response->json('data.nonce');
        $this->assertIsString($nonce);
        $response->assertJsonMissingPath('data.user_code');
        $response->assertJsonPath('data.deep_link', "https://t.me/meo_test_bot?start=hs_{$nonce}");

        $this->start("hs_{$nonce}", 123456, 'Mai', 'vi-VN');

        $user = User::where('telegram_user_id', 123456)->firstOrFail();
        $this->assertSame('vi', $user->locale);
        $this->assertStringContainsString('Rất vui', $this->messages[0]['text']);
        $this->assertLoginOptions($this->messages[0], '/account/pets');
    }

    public function test_existing_user_receives_welcome_back_without_confirmation_keyboard(): void
    {
        User::factory()->create(['name' => 'Athanasius', 'telegram_user_id' => 123456]);
        $this->start(null, 123456, 'Athanasius');

        $this->assertStringContainsString('Welcome back, Athanasius', $this->messages[0]['text']);
        $this->assertLoginOptions($this->messages[0], null);
        $this->assertStringNotContainsString('callback_data', $this->messages[0]['reply_markup']);
    }

    public function test_return_token_logs_in_once_and_expired_links_expose_no_referrer_policy(): void
    {
        $user = User::factory()->create();
        $token = app(TelegramLoginLinkService::class)->issueReturnToken($user, '/account/pets')['token'];

        $this->get('/auth/telegram/return?token='.$token)
            ->assertRedirect('/account/pets?from=telegram')
            ->assertHeader('Referrer-Policy', 'no-referrer');
        $this->assertAuthenticatedAs($user);

        auth()->logout();
        $this->get('/auth/telegram/return?token='.$token)
            ->assertRedirect('/login?via=telegram&expired=telegram')
            ->assertHeader('Referrer-Policy', 'no-referrer');
        $this->assertGuest();
    }

    public function test_handoff_mints_a_fresh_short_lived_link_that_signs_in_another_browser(): void
    {
        // Cookies do not cross browsers, so escaping the webview needs a second token — the
        // one from the chat message was already spent getting here.
        $user = User::factory()->create();

        $url = $this->actingAs($user)
            ->postJson('/api/telegram/handoff', ['redirect_path' => '/account/pets'])
            ->assertOk()
            ->assertJsonPath('data.expires_in', TelegramLoginLinkService::HANDOFF_TOKEN_TTL_SECONDS)
            ->json('data.url');

        $this->assertIsString($url);
        $this->assertStringStartsWith('https://app.example.test/auth/telegram/return?token=', $url);

        $this->asAnotherBrowser();
        $this->get($url)->assertRedirect('/account/pets?from=telegram');
        $this->assertAuthenticatedAs($user);
    }

    public function test_handoff_link_is_single_use(): void
    {
        $user = User::factory()->create();
        $url = $this->actingAs($user)->postJson('/api/telegram/handoff')->assertOk()->json('data.url');

        $this->asAnotherBrowser();
        $this->get((string) $url)->assertRedirect('/?from=telegram');

        $this->asAnotherBrowser();
        $this->get((string) $url)->assertRedirect('/login?via=telegram&expired=telegram');
        $this->assertGuest();
    }

    public function test_handoff_requires_authentication(): void
    {
        $this->postJson('/api/telegram/handoff')->assertUnauthorized();
    }

    public function test_bare_start_never_claims_an_account_through_a_null_link_token(): void
    {
        // `where('telegram_link_token', null)` compiles to `whereNull`, so a payload-less
        // /start must not reach the settings-link lookup at all.
        $victim = User::factory()->create([
            'telegram_link_token' => null,
            'telegram_link_token_expires_at' => now()->addMinutes(30),
        ]);

        $this->start(null, 999999, 'Stranger');

        $victim->refresh();
        $this->assertNull($victim->telegram_chat_id);
        $this->assertNull($victim->telegram_user_id);
        $this->assertDatabaseHas('users', ['telegram_user_id' => 999999]);
    }

    public function test_legacy_passwordless_placeholder_is_recovered_without_creating_a_duplicate(): void
    {
        $orphan = User::factory()->create([
            'password' => null,
            'email' => 'telegram_999000111@telegram.meo-mai-moi.local',
            'telegram_user_id' => null,
            'telegram_chat_id' => null,
        ]);

        $this->start(null, 999000111, 'Reconnecting user');

        $orphan->refresh();
        $this->assertSame(999000111, $orphan->telegram_user_id);
        $this->assertSame('999000111', (string) $orphan->telegram_chat_id);
        $this->assertSame(1, User::where('email', $orphan->email)->count());
        $this->assertLoginOptions($this->messages[0], null);
    }

    public function test_bot_cannot_take_an_identity_from_another_account_or_replace_one(): void
    {
        $owner = User::factory()->create(['telegram_chat_id' => '445566']);
        $target = User::factory()->create([
            'telegram_link_token' => 'pending',
            'telegram_link_token_expires_at' => now()->addMinutes(30),
        ]);
        $this->start('pending', 445566, 'Visitor', 'vi');
        $this->assertSame(__('messages.telegram.conflict', [], 'vi'), $this->messages[0]['text']);
        $this->assertSame('445566', $owner->refresh()->telegram_chat_id);
        $this->assertNull($target->refresh()->telegram_user_id);

        $target->update(['telegram_user_id' => 123]);
        $this->start('pending', 999, 'Visitor');
        $this->assertSame(__('messages.telegram.conflict'), $this->messages[1]['text']);
        $this->assertSame(123, $target->refresh()->telegram_user_id);
        $this->assertSame(2, User::count());
    }

    public function test_start_leaves_muted_alerts_alone_and_cannot_reuse_old_links_after_disconnect(): void
    {
        $user = User::factory()->create(['telegram_user_id' => 123, 'telegram_chat_id' => '123']);
        $type = NotificationType::PLACEMENT_REQUEST_RESPONSE->value;
        NotificationPreference::updatePreference($user, $type, true, true, false);
        $this->start(null, 123, 'Owner');
        $this->assertFalse(NotificationPreference::isTelegramEnabled($user, $type));
        $url = json_decode($this->messages[0]['reply_markup'], true)['inline_keyboard'][0][0]['url'];
        $user->update(['telegram_link_token' => 'pending', 'telegram_link_token_expires_at' => now()->addMinutes(30)]);
        $this->actingAs($user)->deleteJson('/api/telegram/disconnect')->assertOk();
        $this->asAnotherBrowser();
        $this->start('pending', 123, 'Owner');
        $this->assertSame(__('messages.telegram.invalid_token'), $this->messages[1]['text']);
        $this->start(null, 123, 'Owner');
        $this->assertSame(__('messages.telegram.disconnected'), $this->messages[2]['text']);
        $this->assertNull($user->refresh()->telegram_user_id);
        $this->assertSame(1, User::count());

        $this->travel(3)->seconds();
        $user->update(['telegram_link_token' => 'fresh', 'telegram_link_token_expires_at' => now()->addMinutes(30)]);
        $this->start('fresh', 123, 'Owner');
        $this->assertSame(123, $user->refresh()->telegram_user_id);
        $this->get($url)->assertRedirect('/login?via=telegram&expired=telegram');
        $this->assertGuest();
    }

    public function test_settings_link_flow_offers_the_same_two_login_options(): void
    {
        $user = User::factory()->create([
            'telegram_link_token' => 'settings-link-token',
            'telegram_link_token_expires_at' => now()->addMinutes(30),
        ]);

        $this->start('settings-link-token', 445566, 'Linking user');

        $this->assertStringContainsString('Telegram account linked!', $this->messages[0]['text']);
        $this->assertLoginOptions($this->messages[0], null);
        $this->assertSame($user->id, User::where('telegram_user_id', 445566)->firstOrFail()->id);
    }

    public function test_linked_user_locale_outranks_the_telegram_client_language(): void
    {
        User::factory()->create([
            'name' => 'Mai',
            'locale' => 'vi',
            'telegram_user_id' => 445566,
        ]);

        $this->start(null, 445566, 'Mai', 'en');

        $this->assertStringContainsString('Chào mừng trở lại, Mai', $this->messages[0]['text']);
    }

    /** Drops every resolved guard and the session, so the next request looks like a cold browser. */
    private function asAnotherBrowser(): void
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();
    }

    /** @param array<string, mixed> $message */
    private function assertLoginOptions(array $message, ?string $redirectPath): void
    {
        $keyboard = json_decode((string) $message['reply_markup'], true, flags: JSON_THROW_ON_ERROR);
        $buttons = $keyboard['inline_keyboard'][0];
        $this->assertCount(2, $buttons);
        $this->assertArrayHasKey('url', $buttons[0]);
        $this->assertStringContainsString('/auth/telegram/return?token=', $buttons[0]['url']);
        $this->assertStringNotContainsString('token=', $message['text']);
        $this->assertArrayHasKey('web_app', $buttons[1]);
        $this->assertSame('https://app.example.test'.($redirectPath ?? ''), $buttons[1]['web_app']['url']);
        $this->assertStringNotContainsString('token=', $buttons[1]['web_app']['url']);
    }

    private function start(?string $param, int $telegramUserId, string $name, ?string $languageCode = null): void
    {
        $from = ['id' => $telegramUserId, 'first_name' => $name];
        if ($languageCode !== null) {
            $from['language_code'] = $languageCode;
        }

        $this->postJson('/api/webhooks/telegram', [
            'message' => [
                'text' => '/start'.($param === null ? '' : " {$param}"),
                'chat' => ['id' => $telegramUserId, 'type' => 'private'],
                'from' => $from,
            ],
        ])->assertOk();
    }
}
