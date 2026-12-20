<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\NotificationType;
use App\Models\NotificationPreference;
use App\Models\User;
use App\Services\Telegram\TelegramBotApiService;
use App\Services\TelegramAccountService;
use Database\Seeders\PetTypeSeeder;
use Firebase\JWT\JWT;
use Illuminate\Http\Client\Request;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as SocialiteUser;
use Tests\TestCase;

class TelegramOidcTest extends TestCase
{
    private const PATH = '/invite/abc?pet=7#accept';

    private const ONBOARD = '/api/auth/telegram/onboarding';

    private const CALLBACK = '/auth/telegram/callback?state=';

    private const ISSUER = 'https://oauth.telegram.org';

    private \OpenSSLAsymmetricKey $key;

    private array $params;

    private string $jwt;

    private array $keys;

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'telegram.user_bot.username' => 'testbot', 'telegram.user_bot.webhook_secret_token' => 'secret',
            'telegram.user_bot.token' => 'simulated', 'telegram.oidc.enabled' => true,
            'telegram.oidc.client_id' => '123', 'telegram.oidc.client_secret' => 'test-secret',
        ]);
        $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        $rsa = openssl_pkey_get_details($key)['rsa'];
        $this->keys = [['kty' => 'RSA', 'alg' => 'RS256', 'kid' => 'oidc-1',
            'n' => JWT::urlsafeB64Encode($rsa['n']), 'e' => JWT::urlsafeB64Encode($rsa['e'])]];
        $this->key = $key;
        Http::preventStrayRequests();
        Http::fake([
            self::ISSUER.'/token' => fn () => Http::response(['id_token' => $this->jwt, 'access_token' => 'unused']),
            self::ISSUER.'/.well-known/jwks.json' => fn () => Http::response(['keys' => $this->keys]),
        ]);
    }

    private function start(bool $connect = false, string $path = self::PATH): string
    {
        $url = $connect
            ? $this->postJson('/api/sign-in/request', ['provider' => 'telegram', 'action' => 'connect', 'browser' => true])->assertOk()->assertJsonPath('data.oidc', true)->json('data.url')
            : $this->get('/auth/telegram/redirect?locale=vi&redirect='.rawurlencode($path))->assertRedirect()->headers->get('Location');
        $this->assertStringStartsWith(self::ISSUER.'/auth?', $url);
        parse_str(parse_url($url, PHP_URL_QUERY), $params);
        $this->params = $params;
        $this->withCookie(config('session.cookie'), session()->getId());

        return $params['state'];
    }

    private function complete(array $override = [], string $kid = 'oidc-1', ?\OpenSSLAsymmetricKey $key = null): TestResponse
    {
        $claims = $override + [
            'iss' => self::ISSUER, 'aud' => '123', 'sub' => '777', 'nonce' => $this->params['nonce'],
            'iat' => time(), 'exp' => time() + 3600, 'id' => 4321, 'preferred_username' => 'linh', 'name' => 'Linh',
        ];
        $this->jwt = JWT::encode(array_filter($claims, fn ($v) => $v !== null), $key ?? $this->key, 'RS256', $kid);

        return $this->get(self::CALLBACK.$this->params['state'].'&code=approved');
    }

    private function visit(): string
    {
        $this->start();
        $result = $this->complete()->assertRedirect()->assertSessionHas('telegram_origin');
        $token = session('telegram_origin');
        $result->assertRedirect('/login?onboarding='.$token.'&redirect='.rawurlencode(self::PATH));

        return $token;
    }

    public function test_browser_uses_the_signed_profile_id_and_returns_to_the_same_pets_as_mini_app_and_bot(): void
    {
        $this->seed(PetTypeSeeder::class);
        $user = User::factory()->create(['telegram_user_id' => 4321, 'telegram_chat_id' => '4321']);
        User::factory()->create(['telegram_user_id' => 777]);
        $pet = $this->createPetWithOwner($user);
        $type = NotificationType::PLACEMENT_REQUEST_RESPONSE->value;
        NotificationPreference::updatePreference($user, $type, true, true, false);
        $this->start();
        $p = $this->params;
        $this->assertSame('code', $p['response_type']);
        $this->assertSame('openid profile', $p['scope']);
        $this->assertSame('S256', $p['code_challenge_method']);
        $this->assertSame('123', $p['client_id']);
        $this->assertSame('http://laravel.test/auth/telegram/callback', $p['redirect_uri']);
        $this->assertArrayNotHasKey('client_secret', $p);
        $this->assertArrayNotHasKey('code_verifier', $p);
        $this->complete()->assertRedirect(self::PATH)->assertHeader('Referrer-Policy', 'no-referrer');
        Http::assertSent(fn (Request $r) => $r->url() === self::ISSUER.'/token' && $r->method() === 'POST'
            && $r->hasHeader('Authorization', 'Basic '.base64_encode('123:test-secret'))
            && $r['client_id'] === '123' && $r['grant_type'] === 'authorization_code'
            && $r['code'] === 'approved' && $r['redirect_uri'] === $p['redirect_uri']
            && JWT::urlsafeB64Encode(hash('sha256', $r['code_verifier'], true)) === $p['code_challenge']);
        Http::assertSentCount(2);
        $this->assertAuthenticatedAs($user);
        $this->assertPetOwnedBy($pet, auth()->user());
        $this->assertSame('4321', $user->refresh()->telegram_chat_id);
        $this->postJson('/logout')->assertSuccessful();
        $payload = ['auth_date' => time(), 'query_id' => 'query', 'user' => '{"id":4321}'];
        $check = "auth_date={$payload['auth_date']}\nquery_id=query\nuser={$payload['user']}";
        $payload['hash'] = hash_hmac('sha256', $check, hash_hmac('sha256', 'simulated', 'WebAppData', true));
        $this->postJson('/api/auth/telegram/miniapp', ['init_data' => http_build_query($payload)])
            ->assertOk()->assertJsonPath('data.user.id', $user->id);
        $this->assertPetOwnedBy($pet, auth()->user());
        $this->postJson('/logout')->assertSuccessful();
        $this->mock(TelegramBotApiService::class)->shouldReceive('sendMessageWithLoginOptions')->once()
            ->andReturnUsing(function ($chat, $text, $label, $url) use (&$return) {
                $return = $url;
            });
        $this->withHeader('X-Telegram-Bot-Api-Secret-Token', 'secret')->postJson('/api/webhooks/telegram', [
            'message' => ['chat' => ['id' => 4321, 'type' => 'private'], 'from' => ['id' => 4321], 'text' => '/start'],
        ])->assertOk();
        $this->get($return)->assertRedirect();
        $this->assertAuthenticatedAs($user);
        $this->assertPetOwnedBy($pet, auth()->user());
        $this->assertFalse(NotificationPreference::isTelegramEnabled($user, $type));
        $this->assertSame(2, User::count());
    }

    public function test_browser_leaves_group_delivery_disabled_until_the_same_user_starts_the_private_bot(): void
    {
        $user = User::factory()->create(['telegram_user_id' => 4321, 'telegram_chat_id' => '-123']);
        $this->start();
        $this->complete()->assertRedirect(self::PATH);
        $this->assertAuthenticatedAs($user);
        $this->assertSame('-123', $user->refresh()->telegram_chat_id);
        $this->assertNull($user->routeNotificationForTelegram());
        $this->getJson('/api/telegram/status')->assertOk()->assertJsonPath('data.can_deliver', false)
            ->assertJsonPath('data.bot_url', 'https://t.me/testbot?start=login');
        config(['telegram.user_bot.webhook_secret_token' => null]);
        $this->getJson('/api/telegram/status')->assertOk()->assertJsonPath('data.bot_url', null);
        config(['telegram.user_bot.webhook_secret_token' => 'secret']);

        $this->mock(TelegramBotApiService::class)->shouldReceive('sendMessageWithLoginOptions')->once();
        $this->withHeader('X-Telegram-Bot-Api-Secret-Token', 'secret')->postJson('/api/webhooks/telegram', [
            'message' => ['chat' => ['id' => 4321, 'type' => 'private'], 'from' => ['id' => 4321], 'text' => '/start login'],
        ])->assertOk();
        $this->assertSame('4321', $user->refresh()->routeNotificationForTelegram());
        // The webhook ran in a separate request from the browser.
        auth()->forgetGuards();
        $this->actingAs($user, 'web');
        $this->getJson('/api/telegram/status')->assertOk()->assertJsonPath('data.can_deliver', true)
            ->assertJsonPath('data.bot_url', null);
    }

    public function test_onboarding_conflict_after_login_keeps_the_signed_in_account_and_discards_the_proof(): void
    {
        $this->seed(PetTypeSeeder::class);
        $user = User::factory()->create(['telegram_user_id' => 1234]);
        $pet = $this->createPetWithOwner($user);
        $token = $this->visit();
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'existing'])->assertOk();
        $this->postJson('/login', ['email' => $user->email, 'password' => 'Password1secure', 'onboarding' => $token])->assertOk();
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'status'])
            ->assertConflict()->assertJsonPath('data.reason', 'conflict')->assertJsonPath('data.redirect', self::PATH);
        $this->assertAuthenticatedAs($user);
        $this->assertSame(1234, $user->refresh()->telegram_user_id);
        $this->assertPetOwnedBy($pet, $user);

        // Removing the obstacle must not revive the old request.
        $user->update(['telegram_user_id' => null]);
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'confirm', 'account_id' => $user->id])
            ->assertConflict()->assertJsonPath('data.reason', 'conflict');
        $this->assertNull($user->refresh()->telegram_user_id);
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'cancel'])->assertOk();
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'status'])
            ->assertConflict()->assertJsonPath('data.reason', 'invalid_token');
    }

    public function test_a_competing_owner_during_confirmation_keeps_their_pets_and_cannot_be_replaced(): void
    {
        $this->seed(PetTypeSeeder::class);
        $user = User::factory()->create();
        $pet = $this->createPetWithOwner($user);
        $token = $this->visit();
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'existing'])->assertOk();
        $this->postJson('/login', ['email' => $user->email, 'password' => 'Password1secure', 'onboarding' => $token])->assertOk();
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'status'])->assertJsonPath('data.step', 'confirm');
        $owner = User::factory()->create(['telegram_user_id' => 4321]);
        $otherPet = $this->createPetWithOwner($owner);
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'confirm', 'account_id' => $user->id])
            ->assertConflict()->assertJsonPath('data.reason', 'conflict')->assertJsonPath('data.redirect', self::PATH);
        $this->assertAuthenticatedAs($user);
        $this->assertSame(4321, $owner->refresh()->telegram_user_id);
        $this->assertNull($user->refresh()->telegram_user_id);
        $this->assertPetOwnedBy($pet, $user);
        $this->assertPetOwnedBy($otherPet, $owner);
    }

    public function test_guest_creation_conflict_does_not_sign_in_or_leave_a_request_to_reuse(): void
    {
        $token = $this->visit();
        User::factory()->create(['telegram_user_id' => 4321]);
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'create'])
            ->assertConflict()->assertJsonPath('data.reason', 'conflict');
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'existing'])
            ->assertConflict()->assertJsonPath('data.reason', 'invalid_token');
        $this->assertGuest();
        $this->assertSame(1, User::count());
    }

    public function test_unknown_user_must_choose_creation_and_gets_no_delivery_address(): void
    {
        $token = $this->visit();
        $this->assertGuest();
        $this->assertSame(0, User::count());
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'status'])->assertJsonPath('data.step', 'choice');
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'create'])->assertOk()->assertJsonPath('data.redirect', self::PATH);
        $this->postJson(self::ONBOARD, compact('token') + ['action' => 'create'])->assertConflict();
        $user = User::sole();
        $this->assertSame('vi', $user->locale);
        $this->assertSame(4321, $user->telegram_user_id);
        $this->assertNull($user->telegram_chat_id);
        $this->getJson('/api/telegram/status')->assertOk()->assertJsonPath('data.is_connected', true)->assertJsonPath('data.can_deliver', false)
            ->assertJsonPath('data.bot_url', 'https://t.me/testbot?start=login');
    }

    public function test_email_and_google_each_require_confirmation_before_linking(): void
    {
        foreach (['email', 'google'] as $provider) {
            $user = User::factory()->create(['google_id' => $provider]);
            $token = $this->visit();
            $this->postJson(self::ONBOARD, compact('token') + ['action' => 'existing'])->assertOk();
            $this->postJson(self::ONBOARD, compact('token') + ['action' => 'create'])->assertConflict();
            if ($provider === 'email') {
                $this->postJson('/login', ['email' => $user->email, 'password' => 'Password1secure', 'onboarding' => $token])->assertOk();
            } else {
                Socialite::shouldReceive('driver->user')->once()->andReturn((new SocialiteUser)->map(['id' => 'google']));
                $this->withSession(['google_onboarding' => $token])->get('/auth/google/callback')->assertRedirect();
            }
            $this->assertAuthenticatedAs($user);
            $this->assertNull($user->refresh()->telegram_user_id);
            $this->postJson(self::ONBOARD, compact('token') + ['action' => 'status'])->assertJsonPath('data.step', 'confirm');
            $this->postJson(self::ONBOARD, compact('token') + ['action' => 'confirm', 'account_id' => $user->id])
                ->assertOk()->assertJsonPath('data.redirect', self::PATH);
            $this->assertSame(4321, $user->refresh()->telegram_user_id);
            $this->assertNull($user->telegram_chat_id);
            $user->update(['telegram_user_id' => null]);
            $this->postJson('/logout')->assertSuccessful();
        }
    }

    public function test_settings_deposits_one_proof_and_never_logs_in_or_steals_the_identity(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user, 'web');
        $this->start(true);
        $this->complete()->assertRedirect('/settings/account');
        $this->assertNull($user->refresh()->telegram_user_id);
        $confirmation = $this->getJson('/api/sign-in/methods')->assertOk()->json('data.request.confirmation');
        $this->assertNotEmpty($confirmation);
        $this->postJson('/api/sign-in/confirm', compact('confirmation') + ['action' => 'connect'])->assertNoContent();
        $this->assertSame(4321, $user->refresh()->telegram_user_id);
        $this->assertNull($user->telegram_chat_id);
        $other = User::factory()->create();
        auth()->forgetGuards();
        $this->actingAs($other, 'web');
        $this->start(true);
        $this->complete()->assertRedirect('/settings/account');
        $this->getJson('/api/sign-in/methods')->assertJsonPath('data.request.error', 'conflict');
        $this->assertAuthenticatedAs($other);
        $this->assertNull($other->refresh()->telegram_user_id);
        $this->assertSame(4321, $user->refresh()->telegram_user_id);
    }

    public function test_bad_tokens_and_keys_fail_closed_even_when_subject_identifies_a_user(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        User::factory()->create(['telegram_user_id' => 777]);
        foreach ([['id' => null], ['id' => 0], ['id' => '001'], ['id' => 1.5], ['id' => '1e5'], ['id' => true],
            ['id' => '4503599627370496'], ['nonce' => 'wrong'], ['nonce' => null], ['sub' => null],
            ['iss' => 'https://example.org'], ['aud' => '999'], ['aud' => ['123', '456']], ['azp' => '456'],
            ['exp' => time() - 1], ['exp' => null], ['iat' => time() - 3600], ['iat' => time() + 60], ['iat' => null], ['nbf' => time() + 60]] as $bad) {
            $this->start();
            $this->complete($bad)->assertRedirect('/login?telegram_restart=bot&redirect='.rawurlencode(self::PATH));
            $this->assertGuest();
        }
        $this->start();
        $this->complete(kid: 'unknown')->assertRedirectContains('telegram_restart=bot');
        $this->start();
        $this->complete(key: openssl_pkey_new(['private_key_bits' => 2048]))->assertRedirectContains('telegram_restart=bot');
        $this->keys[0]['alg'] = 'HS256';
        $this->start();
        $this->complete()->assertRedirectContains('telegram_restart=bot');
        $this->assertGuest();
        $this->assertSame(1, User::count());
    }

    public function test_expired_cancelled_stale_replayed_and_disabled_returns_do_not_exchange_codes(): void
    {
        $old = $this->start();
        $new = $this->start();
        $this->get(self::CALLBACK.$old.'&code=old')->assertRedirectContains('telegram_restart=bot');
        $this->get(self::CALLBACK.$new.'&error=access_denied&code=ignored')->assertRedirectContains('redirect='.rawurlencode(self::PATH));
        $this->complete()->assertRedirectContains('telegram_restart=bot');
        $this->start();
        $this->travel(6)->minutes();
        $this->complete()->assertRedirectContains('telegram_restart=bot');
        $this->travelBack();
        $this->start();
        config(['telegram.oidc.enabled' => false]);
        $this->complete()->assertRedirectContains('telegram_restart=bot');
        $this->get('/auth/telegram/redirect?redirect=/%252fexample.test')->assertRedirect('/login?telegram_restart=bot&redirect=%2F');
        $this->getJson('/api/settings/public')->assertJsonPath('data.telegram_oidc_enabled', false);
        $this->postJson('/api/auth/telegram/handshake')->assertOk()->assertJsonPath('data.deep_link', fn ($url) => str_starts_with($url, 'https://t.me/testbot?'));
        Http::assertNothingSent();
    }

    public function test_replaced_and_cancelled_settings_requests_cannot_be_used_for_login_or_linking(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user, 'web');
        $this->start(true);
        $this->deleteJson('/api/sign-in/request')->assertNoContent();
        $this->complete()->assertRedirect('/settings/account?telegram=bot');
        $this->start(true);
        $this->postJson('/api/sign-in/request', ['provider' => 'telegram', 'action' => 'connect'])->assertJsonMissingPath('data.oidc');
        $this->complete()->assertRedirect('/settings/account?telegram=bot');
        $this->getJson('/api/sign-in/methods')->assertJsonPath('data.request.confirmation', null);
        $this->start(true);
        $this->postJson('/logout')->assertSuccessful();
        $this->complete()->assertRedirectContains('telegram_restart=bot');
        $this->assertGuest();
        $this->assertNull($user->refresh()->telegram_user_id);
    }

    public function test_reconnecting_a_revoked_legacy_chat_does_not_enable_delivery(): void
    {
        $user = User::factory()->create(['telegram_user_id' => 4321, 'telegram_chat_id' => '4321']);
        $this->travel(-2)->seconds();
        $this->assertTrue(app(TelegramAccountService::class)->disconnect($user));
        $this->travelBack();
        $user->refresh()->update(['telegram_chat_id' => '4321']);
        $this->assertNull($user->routeNotificationForTelegram());
        $this->actingAs($user, 'web');
        $this->start(true);
        $this->complete()->assertRedirect('/settings/account');
        $confirmation = $this->getJson('/api/sign-in/methods')->assertOk()->json('data.request.confirmation');
        $this->postJson('/api/sign-in/confirm', compact('confirmation') + ['action' => 'connect'])->assertNoContent();
        $this->assertSame(4321, $user->refresh()->telegram_user_id);
        $this->assertNull($user->routeNotificationForTelegram());
    }

    public function test_a_different_browser_or_authenticated_account_cannot_spend_guest_state(): void
    {
        $this->start();
        $this->withCookie(config('session.cookie'), str_repeat('x', 40));
        $this->complete()->assertRedirectContains('telegram_restart=bot');
        $this->start();
        $user = User::factory()->create();
        $this->actingAs($user, 'web');
        $this->complete()->assertRedirect('/settings/account?telegram=bot');
        $this->assertAuthenticatedAs($user);
        $this->assertNull($user->refresh()->telegram_user_id);
        Http::assertNothingSent();
    }

    public function test_missing_credentials_keep_the_bot_and_failed_link_can_be_retried_with_the_bot(): void
    {
        $this->getJson('/api/settings/public')->assertJsonPath('data.telegram_oidc_enabled', true);
        $this->actingAs(User::factory()->create(), 'web');
        $this->start(true);
        $this->complete(['id' => null])->assertRedirect('/settings/account?telegram=bot');
        $this->getJson('/api/sign-in/methods')->assertJsonPath('data.request.error', 'invalid_token');
        config(['telegram.oidc.client_secret' => null]);
        $this->getJson('/api/settings/public')->assertJsonPath('data.telegram_oidc_enabled', false);
        $this->postJson('/api/sign-in/request', ['provider' => 'telegram', 'action' => 'connect', 'browser' => true])
            ->assertOk()->assertJsonPath('data.url', fn ($url) => str_starts_with($url, 'https://t.me/testbot?start='));
    }

    public function test_browser_attempts_do_not_spend_the_password_reset_limit(): void
    {
        for ($i = 0; $i < 3; $i++) {
            $this->get(self::CALLBACK.$this->start().'&error=access_denied')->assertRedirect();
        }
        $this->getJson('/api/password/reset/invalid?email=guest@example.test')->assertUnprocessable();
    }

    public function test_disconnection_after_start_revokes_the_browser_attempt(): void
    {
        $owner = User::factory()->create(['telegram_user_id' => 4321]);
        $this->start();
        $this->assertTrue(app(TelegramAccountService::class)->disconnect($owner));
        $this->complete()->assertRedirectContains('telegram_restart=conflict');
        $this->assertGuest();
    }
}
