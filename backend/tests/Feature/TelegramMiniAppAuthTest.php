<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\NotificationType;
use App\Models\NotificationPreference;
use App\Models\User;
use App\Services\NotificationService;
use App\Services\TelegramAccountService;
use Database\Seeders\PetTypeSeeder;
use GuzzleHttp\Psr7\Response;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Str;
use NotificationChannels\Telegram\Telegram;
use Tests\TestCase;

class TelegramMiniAppAuthTest extends TestCase
{
    private string $botToken = '123456:test-telegram-bot-token';

    protected function setUp(): void
    {
        parent::setUp();

        Config::set('telegram.user_bot.token', $this->botToken);
    }

    public function test_it_registers_and_authenticates_new_user_from_valid_init_data(): void
    {
        $initData = $this->buildInitData([
            'id' => 777001,
            'username' => 'mini_app_user',
            'first_name' => 'Mini',
            'last_name' => 'App',
        ]);

        $response = $this->postJson('/api/auth/telegram/miniapp', [
            'init_data' => $initData,
        ]);

        $response
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.created', true)
            ->assertJsonPath('data.linked_telegram', true)
            ->assertJsonPath('data.user.name', 'Mini App');

        $userId = $response->json('data.user.id');
        $this->assertIsInt($userId);

        $user = User::find($userId);
        $this->assertNotNull($user);
        $this->assertSame(777001, (int) $user->telegram_user_id);
        $this->assertSame('mini_app_user', $user->telegram_username);
        $this->assertNotNull($user->email_verified_at);
        $this->assertSame('telegram_777001@telegram.meo-mai-moi.local', $user->email);
    }

    public function test_it_authenticates_existing_telegram_user(): void
    {
        $user = User::factory()->create([
            'telegram_user_id' => 998877,
            'telegram_username' => 'old_username',
            'telegram_first_name' => 'Old',
            'telegram_last_name' => 'Name',
        ]);

        $initData = $this->buildInitData([
            'id' => 998877,
            'username' => 'new_username',
            'first_name' => 'New',
            'last_name' => 'Person',
        ]);

        $response = $this->postJson('/api/auth/telegram/miniapp', [
            'init_data' => $initData,
        ]);

        $response
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.created', false);

        $user->refresh();
        $this->assertSame('new_username', $user->telegram_username);
        $this->assertSame('New', $user->telegram_first_name);
        $this->assertSame('Person', $user->telegram_last_name);
    }

    public function test_it_rejects_invalid_telegram_signature(): void
    {
        $initData = $this->buildInitData([
            'id' => 123,
            'username' => 'broken_sig',
        ]);

        $tampered = preg_replace('/hash=[a-f0-9]+/i', 'hash=deadbeef', $initData);

        $response = $this->postJson('/api/auth/telegram/miniapp', [
            'init_data' => $tampered,
        ]);

        $response
            ->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Invalid Telegram signature.');
    }

    public function test_it_rejects_expired_auth_payload(): void
    {
        $initData = $this->buildInitData([
            'id' => 456,
            'username' => 'expired_payload',
        ], time() - 3600);

        $response = $this->postJson('/api/auth/telegram/miniapp', [
            'init_data' => $initData,
        ]);

        $response
            ->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Telegram auth data expired.');
    }

    public function test_it_rejects_rapid_replay_payload(): void
    {
        $queryId = 'q_'.Str::random(10);
        $initData = $this->buildInitData([
            'id' => 717171,
            'username' => 'replay_check',
        ], time(), $queryId);

        $first = $this->postJson('/api/auth/telegram/miniapp', [
            'init_data' => $initData,
        ]);
        $first->assertOk();

        $second = $this->postJson('/api/auth/telegram/miniapp', [
            'init_data' => $initData,
        ]);

        $second
            ->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Duplicate Telegram auth payload.');
    }

    public function test_it_links_authenticated_user_with_telegram_from_mini_app_init_data(): void
    {
        $user = User::factory()->create([
            'telegram_chat_id' => null,
            'telegram_user_id' => null,
        ]);

        NotificationPreference::create([
            'user_id' => $user->id,
            'notification_type' => NotificationType::PLACEMENT_REQUEST_RESPONSE->value,
            'email_enabled' => true,
            'in_app_enabled' => true,
            'telegram_enabled' => false,
        ]);

        $initData = $this->buildInitData([
            'id' => 808080,
            'username' => 'linking_user',
            'first_name' => 'Link',
            'last_name' => 'Miniapp',
        ]);

        $response = $this
            ->actingAs($user)
            ->postJson('/api/telegram/link-miniapp', [
                'init_data' => $initData,
            ]);

        $response->assertNoContent();
        $this->assertNull($user->refresh()->telegram_user_id);
        $this->confirmTelegram();

        $user->refresh();
        $this->assertSame('808080', (string) $user->telegram_chat_id);
        $this->assertSame(808080, (int) $user->telegram_user_id);
        $this->assertSame('linking_user', $user->telegram_username);

        $this->assertDatabaseHas('notification_preferences', [
            'user_id' => $user->id,
            'notification_type' => NotificationType::PLACEMENT_REQUEST_RESPONSE->value,
            'telegram_enabled' => false,
        ]);
    }

    public function test_it_refuses_to_move_an_existing_telegram_identity(): void
    {
        $staleTelegramUser = User::factory()->create([
            'telegram_chat_id' => '808080',
            'telegram_user_id' => 808080,
            'telegram_username' => 'stale_user',
            'telegram_first_name' => 'Stale',
            'telegram_last_name' => 'User',
            'telegram_photo_url' => 'https://example.com/stale.jpg',
            'telegram_last_authenticated_at' => now(),
        ]);

        $targetUser = User::factory()->create([
            'telegram_chat_id' => null,
            'telegram_user_id' => null,
        ]);

        $initData = $this->buildInitData([
            'id' => 808080,
            'username' => 'linked_user',
            'first_name' => 'Linked',
            'last_name' => 'User',
        ]);

        $response = $this
            ->actingAs($targetUser)
            ->postJson('/api/telegram/link-miniapp', [
                'init_data' => $initData,
            ]);

        $response->assertConflict()->assertJsonPath('message', __('messages.telegram.conflict'));
        $this->assertNull($targetUser->refresh()->telegram_user_id);
        $this->assertNull($targetUser->telegram_chat_id);
        $this->assertSame('808080', $staleTelegramUser->refresh()->telegram_chat_id);
        $this->assertSame(808080, $staleTelegramUser->telegram_user_id);
        $this->assertSame('stale_user', $staleTelegramUser->telegram_username);
        $this->assertAuthenticatedAs($targetUser);
    }

    public function test_auto_sign_in_never_switches_a_live_session_or_creates_another_account(): void
    {
        $current = User::factory()->create();
        User::factory()->create(['telegram_user_id' => 123]);
        foreach ([123, 456] as $id) {
            $this->actingAs($current, 'web')->postJson('/api/auth/telegram/miniapp', [
                'init_data' => $this->buildInitData(['id' => $id]),
            ])->assertConflict();
            $this->assertAuthenticatedAs($current, 'web');
        }
        $this->assertSame(2, User::count());
    }

    public function test_link_cannot_replace_the_targets_legacy_placeholder_identity(): void
    {
        $current = User::factory()->create(['email' => 'telegram_123@telegram.meo-mai-moi.local', 'password' => null]);
        $this->actingAs($current)->postJson('/api/telegram/link-miniapp', [
            'init_data' => $this->buildInitData(['id' => 456]),
        ])->assertConflict();
        $this->assertNull($current->refresh()->telegram_user_id);
    }

    public function test_active_identity_still_opens_its_pets_when_an_old_placeholder_exists(): void
    {
        $this->seed(PetTypeSeeder::class);
        $owner = User::factory()->create(['telegram_user_id' => 123]);
        $pet = $this->createPetWithOwner($owner);
        $legacy = User::factory()->create(['email' => 'telegram_123@telegram.meo-mai-moi.local', 'password' => null]);

        $this->postJson('/api/auth/telegram/miniapp', [
            'init_data' => $this->buildInitData(['id' => 123], chatId: -234),
        ])->assertOk()->assertJsonPath('data.user.id', $owner->id);
        $this->assertAuthenticatedAs($owner, 'web');
        $this->assertPetOwnedBy($pet, $owner);
        $this->assertSame('123', $owner->refresh()->telegram_chat_id);
        $this->assertNull($legacy->refresh()->telegram_user_id);
    }

    public function test_mini_app_requires_explicit_reconnection_of_a_leftover_chat_after_disconnect(): void
    {
        $this->seed(PetTypeSeeder::class);
        $original = User::factory()->create(['telegram_user_id' => 123]);
        $other = User::factory()->create(['telegram_chat_id' => '123']);
        $originalPet = $this->createPetWithOwner($original);
        $otherPet = $this->createPetWithOwner($other);

        $telegram = $this->mock(Telegram::class);
        $telegram->shouldReceive('setToken')->andReturnSelf();
        $telegram->shouldReceive('sendMessage')->andReturn(new Response(200));
        $notifications = app(NotificationService::class);
        $enabled = NotificationType::PLACEMENT_REQUEST_RESPONSE->value;
        $muted = NotificationType::VACCINATION_REMINDER->value;
        NotificationPreference::updatePreference($other, $enabled, false, false, true);
        NotificationPreference::updatePreference($other, $muted, false, false, false);

        $this->travel(-5)->seconds();
        $this->actingAs($original)->postJson('/api/sign-in/confirm', ['action' => 'remove-telegram', 'password' => 'Password1secure'])->assertNoContent();
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->travelBack();
        $data = ['init_data' => $this->buildInitData(['id' => 123])];
        $this->postJson('/api/auth/telegram/miniapp', $data)->assertConflict()
            ->assertJsonPath('message', __('messages.telegram.disconnected'));
        $this->assertGuest();
        $this->assertNull($other->refresh()->telegram_user_id);

        $this->actingAs($other)->getJson('/api/telegram/status')->assertJsonPath('data.is_connected', false);
        $notifications->send($other, $enabled, ['title' => 'Withheld']);
        $telegram->shouldNotHaveReceived('sendMessage');
        $this->assertTrue(NotificationPreference::isTelegramEnabled($other, $enabled));

        $this->postJson('/api/telegram/link-miniapp', $data)->assertNoContent();
        $this->confirmTelegram();
        $this->actingAs($other->refresh())->getJson('/api/telegram/status')->assertJsonPath('data.is_connected', true);
        $notifications->send($other, $enabled, ['title' => 'After reconnect']);
        $notifications->send($other, $muted, ['title' => 'Muted']);
        $telegram->shouldHaveReceived('sendMessage')->once();
        $telegram->shouldHaveReceived('sendMessage')->withArgs(
            fn (array $message): bool => $message['chat_id'] === '123' && $message['text'] === '<b>After reconnect</b>'
        );
        $this->assertTrue(NotificationPreference::isTelegramEnabled($other, $enabled));
        $this->assertFalse(NotificationPreference::isTelegramEnabled($other, $muted));

        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->postJson('/api/auth/telegram/miniapp', ['init_data' => $this->buildInitData(['id' => 123])])
            ->assertOk()->assertJsonPath('data.user.id', $other->id);
        $this->assertAuthenticatedAs($other, 'web');
        $this->assertNull($original->refresh()->telegram_user_id);
        $this->assertPetOwnedBy($originalPet, $original);
        $this->assertPetOwnedBy($otherPet, $other);
        $this->assertSame(2, User::count());
    }

    public function test_mini_app_recovers_an_obsolete_group_chat_only_without_competing_private_claims(): void
    {
        $this->seed(PetTypeSeeder::class);
        $owner = User::factory()->create(['telegram_user_id' => 123, 'telegram_chat_id' => '-100567', 'password' => null]);
        $pet = $this->createPetWithOwner($owner);
        $other = User::factory()->create(['telegram_chat_id' => '123']);
        $this->postJson('/api/auth/telegram/miniapp', ['init_data' => $this->buildInitData(['id' => 123])])
            ->assertConflict();
        $this->assertGuest();
        $this->assertSame('-100567', $owner->refresh()->telegram_chat_id);
        $this->assertSame('123', $other->refresh()->telegram_chat_id);

        $other->update(['telegram_chat_id' => null]);
        $this->postJson('/api/auth/telegram/miniapp', ['init_data' => $this->buildInitData(['id' => 123], chatId: -456)])
            ->assertOk()->assertJsonPath('data.user.id', $owner->id);
        $this->assertAuthenticatedAs($owner, 'web');
        $this->assertSame('123', $owner->refresh()->telegram_chat_id);
        $this->assertPetOwnedBy($pet, $owner);
        $this->assertSame(2, User::count());
    }

    public function test_ambiguous_chat_and_id_cannot_overwrite_either_account_on_sign_in(): void
    {
        $owner = User::factory()->create(['telegram_user_id' => 123]);
        $other = User::factory()->create(['telegram_chat_id' => '123']);
        $this->postJson('/api/auth/telegram/miniapp', ['init_data' => $this->buildInitData(['id' => 123])])
            ->assertConflict();
        $this->assertGuest();
        $this->assertNull($owner->refresh()->telegram_chat_id);
        $this->assertNull($other->refresh()->telegram_user_id);
        $this->assertSame(2, User::count());
    }

    public function test_placeholder_cannot_be_claimed_by_linking_or_overwrite_a_newer_identity(): void
    {
        $owner = User::factory()->create(['email' => 'telegram_123@telegram.meo-mai-moi.local', 'password' => null]);
        $target = User::factory()->create();
        $data = ['init_data' => $this->buildInitData(['id' => 123])];
        $this->actingAs($target)->postJson('/api/telegram/link-miniapp', $data)->assertConflict();
        $this->assertNull($target->refresh()->telegram_user_id);
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $owner->update(['telegram_user_id' => 999]);
        $this->postJson('/api/auth/telegram/miniapp', $data)->assertConflict();
        $this->assertSame(999, $owner->refresh()->telegram_user_id);
        $this->assertSame(2, User::count());
    }

    public function test_last_method_cannot_be_removed_even_with_a_placeholder_password(): void
    {
        foreach ([
            ['password' => null],
            ['email' => 'telegram_123@telegram.meo-mai-moi.local'],
        ] as $index => $attributes) {
            $user = User::factory()->create($attributes + ['telegram_user_id' => 123 + $index]);
            $this->actingAs($user)->getJson('/api/telegram/status')->assertOk()
                ->assertJsonPath('data.is_connected', true)->assertJsonPath('data.can_disconnect', false);
            $this->postJson('/api/sign-in/confirm', ['action' => 'remove-telegram', 'password' => 'Password1secure'])->assertUnprocessable();
            $this->assertSame(123 + $index, $user->refresh()->telegram_user_id);
        }
    }

    public function test_unverified_email_is_not_a_backup_even_for_an_admin_disconnect(): void
    {
        $user = User::factory()->unverified()->create(['telegram_chat_id' => '123']);
        $this->assertFalse(app(TelegramAccountService::class)->disconnect($user));
        $this->assertSame('123', $user->refresh()->telegram_chat_id);
    }

    public function test_google_backup_allows_disconnect_but_old_mini_app_proof_cannot_relink(): void
    {
        $user = User::factory()->create([
            'email' => 'telegram_123@telegram.meo-mai-moi.local',
            'password' => null, 'google_id' => 'google-123', 'telegram_user_id' => 123,
        ]);
        $data = ['init_data' => $this->buildInitData(['id' => 123], time() - 10)];
        $this->actingAs($user);
        $this->assertTrue(app(TelegramAccountService::class)->disconnect($user));
        $this->postJson('/api/telegram/link-miniapp', $data)->assertConflict();
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->postJson('/api/auth/telegram/miniapp', ['init_data' => $this->buildInitData(['id' => 123], time() + 2)])
            ->assertConflict();
        $this->assertGuest();
        $this->assertNull($user->refresh()->telegram_user_id);
        $this->assertSame(1, User::count());
    }

    public function test_it_authenticates_existing_user_found_by_telegram_chat_id(): void
    {
        $user = User::factory()->create([
            'telegram_chat_id' => '909090',
            'telegram_user_id' => null,
            'telegram_username' => null,
        ]);

        $initData = $this->buildInitData([
            'id' => 909090,
            'username' => 'chat_linked_user',
            'first_name' => 'Chat',
            'last_name' => 'Linked',
        ]);

        $response = $this->postJson('/api/auth/telegram/miniapp', [
            'init_data' => $initData,
        ]);

        $response
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.created', false)
            ->assertJsonPath('data.user.id', $user->id);

        $user->refresh();
        $this->assertSame(909090, (int) $user->telegram_user_id);
        $this->assertSame('909090', (string) $user->telegram_chat_id);
        $this->assertSame('chat_linked_user', $user->telegram_username);

        $profileResponse = $this->getJson('/api/users/me');
        $profileResponse
            ->assertOk()
            ->assertJsonPath('data.id', $user->id);
    }

    /**
     * @param  array{id:int,username?:string,first_name?:string,last_name?:string,photo_url?:string}  $telegramUser
     */
    private function buildInitData(array $telegramUser, ?int $authDate = null, ?string $queryId = null, bool $withQueryId = true, ?int $chatId = null): string
    {
        $authDate ??= time();
        $queryId ??= 'query_'.Str::random(12);

        $userJson = json_encode($telegramUser, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        $payload = [
            'auth_date' => (string) $authDate,
            'user' => $userJson,
        ];

        if ($chatId !== null) {
            $payload['chat'] = json_encode(['id' => $chatId, 'type' => 'group']);
        }

        if ($withQueryId) {
            $payload['query_id'] = $queryId;
        }

        ksort($payload);

        $checkString = collect($payload)
            ->map(fn (string $value, string $key): string => sprintf('%s=%s', $key, $value))
            ->implode("\n");

        $secretKey = hash_hmac('sha256', $this->botToken, 'WebAppData', true);
        $hash = hash_hmac('sha256', $checkString, $secretKey);

        $withHash = $payload;
        $withHash['hash'] = $hash;

        return http_build_query($withHash, '', '&', PHP_QUERY_RFC3986);
    }

    public function test_it_rejects_replay_after_the_first_thirty_seconds(): void
    {
        $initData = $this->buildInitData([
            'id' => 727272,
            'username' => 'late_replay',
        ], withQueryId: false);

        $this->postJson('/api/auth/telegram/miniapp', ['init_data' => $initData])->assertOk();

        auth()->guard('web')->logout();
        $this->travel(31)->seconds();

        $this->postJson('/api/auth/telegram/miniapp', ['init_data' => $initData])
            ->assertStatus(422)
            ->assertJsonPath('message', 'Duplicate Telegram auth payload.');
    }

    public function test_same_init_data_cannot_sign_in_and_then_link_a_different_account(): void
    {
        $user = User::factory()->create([
            'telegram_chat_id' => null,
            'telegram_user_id' => null,
        ]);

        $initData = $this->buildInitData([
            'id' => 737373,
            'username' => 'sign_in_then_link',
        ]);

        $this->postJson('/api/auth/telegram/miniapp', ['init_data' => $initData])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->flushSession();

        $this->actingAs($user, 'web')
            ->postJson('/api/telegram/link-miniapp', ['init_data' => $initData])
            ->assertConflict();
    }

    private function confirmTelegram(): void
    {
        $confirmation = $this->getJson('/api/sign-in/methods')->assertOk()->json('data.request.confirmation');
        $this->postJson('/api/sign-in/confirm', ['action' => 'connect', 'confirmation' => $confirmation])->assertNoContent();
    }
}
