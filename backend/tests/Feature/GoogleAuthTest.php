<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\FrontendPathService;
use App\Services\Telegram\TelegramOnboarding;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\Psr7\Response;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Http;
use Laravel\Socialite\Contracts\Provider;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;
use Laravel\Socialite\Two\User as SocialiteUser;
use Mockery;
use RuntimeException;
use Tests\TestCase;

class GoogleAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.frontend_url' => 'https://frontend.test']);
    }

    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    public function test_redirect_route_stores_redirect_and_sends_to_google(): void
    {
        $provider = Mockery::mock(Provider::class);
        $provider->shouldReceive('scopes')->once()->with(['openid', 'profile', 'email'])->andReturnSelf();
        $provider->shouldReceive('redirect')
            ->once()
            ->andReturn(new RedirectResponse('https://accounts.google.com/o/oauth2/auth'));

        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);

        $response = $this->get('/auth/google/redirect?redirect=/account/pets');

        $response->assertRedirect('https://accounts.google.com/o/oauth2/auth');
        $this->assertEquals('/account/pets', session('google_redirect'));
    }

    public function test_callback_creates_new_user_and_logs_in(): void
    {
        $tinyPng = base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO3Z1WQAAAAASUVORK5CYII='
        );

        Http::fake([
            'lh3.googleusercontent.com/*' => Http::response($tinyPng, 200, ['Content-Type' => 'image/png']),
        ]);

        $this->mockGoogleUser([
            'id' => 'google-123',
            'email' => 'new@example.com',
            'name' => 'Google Person',
            'avatar' => 'https://lh3.googleusercontent.com/avatar.png',
            'token' => 'token-abc',
            'refresh_token' => 'refresh-token-xyz',
        ]);

        $response = $this->withSession(['google_redirect' => '/account/pets'])->get('/auth/google/callback');

        $response->assertRedirect('https://frontend.test/account/pets');

        $user = User::where('email', 'new@example.com')->first();
        $this->assertNotNull($user);
        $this->assertAuthenticatedAs($user);
        $this->assertNull($user->password);
        $this->assertEquals('google-123', $user->google_id);
        $this->assertEquals('token-abc', $user->google_token);
        $this->assertEquals('refresh-token-xyz', $user->google_refresh_token);
        $this->assertNotNull($user->avatar_url);
        $this->assertNotNull($user->email_verified_at);
    }

    public function test_callback_updates_existing_google_user(): void
    {
        $user = User::factory()->create([
            'google_id' => 'google-123',
            'google_token' => 'old-token',
            'google_refresh_token' => 'old-refresh',
            'email_verified_at' => null,
        ]);

        $this->mockGoogleUser([
            'id' => 'google-123',
            'email' => $user->email,
            'name' => $user->name,
            'avatar' => 'https://example.com/new-avatar.png',
            'token' => 'new-token',
            'refresh_token' => 'new-refresh',
        ]);

        $response = $this->get('/auth/google/callback');

        $response->assertRedirect('https://frontend.test/account/pets');

        $user->refresh();
        $this->assertAuthenticatedAs($user);
        $this->assertEquals('new-token', $user->google_token);
        $this->assertEquals('new-refresh', $user->google_refresh_token);
        $this->assertNotNull($user->email_verified_at);
    }

    public function test_callback_redirects_to_existing_sign_in_without_linking_google(): void
    {
        $existing = User::factory()->create([
            'email' => 'taken@example.com',
            'google_id' => null,
            'google_token' => null,
            'google_refresh_token' => null,
            'email_verified_at' => null,
        ]);

        $this->mockGoogleUser([
            'id' => 'google-999',
            'email' => $existing->email,
            'name' => 'Another User',
            'avatar' => 'https://example.com/linked-avatar.png',
            'token' => 'linked-token',
            'refresh_token' => 'linked-refresh',
        ]);

        $this->withSession(['google_redirect' => '/pets/42'])->get('/auth/google/callback')
            ->assertRedirect('https://frontend.test/login?error=email_exists&redirect=%2Fpets%2F42');
        $this->assertGuest();
        $this->assertSame(1, User::count());
        $existing->refresh();
        $this->assertNull($existing->google_id);
        $this->assertNull($existing->google_token);
        $this->assertNull($existing->google_refresh_token);
        $this->assertNull($existing->email_verified_at);
    }

    public function test_case_insensitive_email_match_cannot_replace_google_identity(): void
    {
        $user = User::factory()->create(['email' => 'Taken@example.com', 'google_id' => 'original', 'google_token' => 'old']);
        $this->mockGoogleUser(['id' => 'different', 'email' => 'taken@example.com']);

        $this->get('/auth/google/callback')->assertRedirect('https://frontend.test/login?error=email_exists');
        $this->assertGuest();
        $this->assertSame(1, User::count());
        $this->assertSame('original', $user->refresh()->google_id);
        $this->assertSame('old', $user->google_token);
    }

    public function test_google_id_wins_without_verifying_an_unrelated_address(): void
    {
        $user = User::factory()->unverified()->create(['google_id' => 'original']);
        $other = User::factory()->create();
        $this->mockGoogleUser(['id' => 'original', 'email' => $other->email]);

        $this->get('/auth/google/callback')->assertRedirect('https://frontend.test/account/pets');
        $this->assertAuthenticatedAs($user);
        $this->assertNull($user->refresh()->email_verified_at);
        $this->assertNull($other->refresh()->google_id);
    }

    public function test_callback_redirects_when_google_returns_no_email(): void
    {
        $this->mockGoogleUser([
            'id' => 'google-no-email',
            'email' => null,
            'name' => 'No Email User',
        ]);

        $response = $this->get('/auth/google/callback');

        $response->assertRedirect('https://frontend.test/login?error=missing_email');
        $this->assertGuest();
        $this->assertEquals(0, User::count());
    }

    public function test_callback_does_not_link_existing_account_when_google_email_is_unverified(): void
    {
        $existing = User::factory()->create([
            'email' => 'unverified@example.com',
            'google_id' => null,
            'email_verified_at' => null,
        ]);

        $this->mockGoogleUser([
            'id' => 'google-unverified',
            'email' => $existing->email,
            'email_verified' => false,
        ]);

        $response = $this->get('/auth/google/callback');

        $response->assertRedirect('https://frontend.test/login?error=email_not_verified');
        $this->assertGuest();

        $existing->refresh();
        $this->assertNull($existing->google_id);
        $this->assertNull($existing->email_verified_at);
    }

    public function test_callback_does_not_create_user_when_google_email_is_unverified(): void
    {
        $this->mockGoogleUser([
            'email' => 'fresh-unverified@example.com',
            'email_verified' => false,
        ]);

        $response = $this->get('/auth/google/callback');

        $response->assertRedirect('https://frontend.test/login?error=email_not_verified');
        $this->assertGuest();
        $this->assertEquals(0, User::count());
    }

    public function test_returning_google_user_with_unverified_email_is_not_marked_verified(): void
    {
        $user = User::factory()->create([
            'google_id' => 'google-returning',
            'email_verified_at' => null,
        ]);

        $this->mockGoogleUser([
            'id' => 'google-returning',
            'email' => $user->email,
            'email_verified' => false,
        ]);

        $this->get('/auth/google/callback');

        $this->assertNull($user->refresh()->email_verified_at);
    }

    public function test_callback_with_invalid_state_redirects_without_reporting(): void
    {
        Exceptions::fake();
        $this->mockProviderThrowing(new InvalidStateException);

        $this->get('/auth/google/callback')
            ->assertRedirect('https://frontend.test/login?error=oauth_failed');

        Exceptions::assertNothingReported();
        $this->assertGuest();
    }

    public function test_callback_reports_other_provider_failures(): void
    {
        Exceptions::fake();
        $this->mockProviderThrowing(new RuntimeException('token exchange failed'));

        $this->get('/auth/google/callback')
            ->assertRedirect('https://frontend.test/login?error=oauth_failed');

        Exceptions::assertReported(RuntimeException::class);
        $this->assertGuest();
    }

    public function test_telegram_existing_account_google_retry_never_registers_and_requires_confirmation(): void
    {
        $owner = User::factory()->create(['google_id' => 'known', 'password' => null]);
        $token = app(TelegramOnboarding::class)->start([
            'telegram_user_id' => 788, 'telegram_username' => 'linh', 'telegram_chat_id' => '788', 'auth_date_ms' => now()->getTimestampMs(),
        ], '/pets/4', 'en', 'existing');
        $this->mockGoogleUser(['id' => 'unknown']);
        $this->withSession(['google_onboarding' => $token])->get('/auth/google/callback')
            ->assertRedirect('https://frontend.test/login?error=unknown_google&onboarding='.$token);
        $this->assertSame(1, User::count());
        $this->assertGuest();
        $this->mockGoogleUser(['id' => 'known']);
        $this->get('/auth/google/callback')->assertRedirect('https://frontend.test/login?onboarding='.$token);
        $this->assertAuthenticatedAs($owner);
        $this->assertNull($owner->refresh()->telegram_user_id);
        $url = '/api/auth/telegram/onboarding';
        $this->postJson($url, ['action' => 'status', 'token' => $token])->assertOk()->assertJsonPath('data.account_id', $owner->id);
        $confirm = ['action' => 'confirm', 'token' => $token, 'account_id' => $owner->id];
        $owner->update(['google_id' => 'changed']);
        $this->postJson($url, $confirm)->assertConflict();
        $this->assertNull($owner->refresh()->telegram_user_id);
        $owner->update(['google_id' => 'known']);
        $this->postJson($url, $confirm)->assertOk()->assertJsonPath('data.redirect', '/pets/4');
        $this->assertSame(788, $owner->refresh()->telegram_user_id);
        $this->postJson('/logout');
        $this->postJson($url, ['action' => 'resume', 'token' => $token])->assertConflict();
        $this->withSession(['telegram_origin' => $token])->postJson($url, ['action' => 'resume', 'token' => $token])->assertOk();
        $this->assertAuthenticatedAs($owner);
        $this->postJson($url, ['action' => 'resume', 'token' => $token])->assertConflict();
        $this->assertSame(1, User::count());
    }

    public function test_expired_telegram_handoffs_restart_in_telegram_before_or_after_google(): void
    {
        $path = '/invite/abc?lang=vi#accept';
        $token = app(TelegramOnboarding::class)->start(['telegram_user_id' => 721], $path, 'en', 'existing');
        $this->travel(6)->minutes();
        $restart = 'https://frontend.test/login?telegram_restart=expired';
        $this->get('/auth/google/redirect?onboarding='.$token.'&redirect='.rawurlencode($path))
            ->assertRedirect($restart.'&redirect='.rawurlencode($path));
        $this->get('/auth/google/redirect?onboarding='.$token.'&redirect=//unsafe.example')
            ->assertRedirect($restart);
        $this->assertSame(0, User::count());

        $this->mockGoogleUser(['id' => 'unlinked']);
        $this->withSession(['google_onboarding' => $token, 'google_redirect' => $path])
            ->get('/auth/google/callback')->assertRedirect($restart.'&redirect='.rawurlencode($path));
        $this->assertGuest();
        $this->assertSame(0, User::count());
    }

    public function test_google_registration_and_errors_keep_only_safe_destinations(): void
    {
        $path = '/invite/token?x=1&x=2#accept';
        $this->mockProviderThrowing(new InvalidStateException);
        $this->withSession(['google_redirect' => $path])->get('/auth/google/callback')
            ->assertRedirect('https://frontend.test/login?error=oauth_failed&redirect='.rawurlencode($path));
        $this->mockGoogleUser();
        $this->withSession(['google_redirect' => $path])->get('/auth/google/callback')
            ->assertRedirect('https://frontend.test'.$path);
        foreach (['https://example.com', '//host', '/\\host', '/%255chost', '/%2fhost', "/\thost", '/x/..//host'] as $bad) {
            $this->assertNull(app(FrontendPathService::class)->sanitize($bad));
        }
    }

    public function test_lost_session_recovers_only_a_telegram_restart_from_socialite_state(): void
    {
        $owner = User::factory()->create(['google_id' => 'known']);
        $this->actingAs($owner, 'web');
        $path = '/invite/abc?via=telegram#join';
        [$token, $state, $http] = $this->startTelegramGoogle($path);
        $sessionId = session()->getId();
        $this->withCookie(config('session.cookie'), $sessionId)->postJson('/logout')->assertOk();
        $this->assertNotSame($sessionId, session()->getId());
        $this->assertGuest();
        $this->assertFalse(session()->has('state'));
        $this->assertFalse(session()->has('google_onboarding'));

        $url = '/auth/google/callback?'.http_build_query([
            'state' => $state, 'code' => 'unused', 'redirect' => '/ignored', 'onboarding' => $token,
        ]);
        $this->withCookie(config('session.cookie'), session()->getId());
        $restart = 'https://frontend.test/login?telegram_restart=expired';
        $this->get($url)->assertRedirect($restart.'&redirect='.rawurlencode($path))
            ->assertSessionMissing('google_onboarding')->assertSessionMissing('telegram_account')->assertSessionMissing('state');
        $this->postJson('/api/auth/telegram/onboarding', ['token' => $token, 'action' => 'status'])->assertConflict();

        $this->travel(16)->minutes();
        $this->get($url)->assertRedirect($restart);
        $this->assertGuest();
        $this->assertSame(1, User::count());
        $this->assertNull($owner->refresh()->telegram_user_id);
        $this->assertSame(2, $http->count(), 'A stale callback must never exchange the code.');
    }

    public function test_stale_telegram_callback_does_not_consume_another_sessions_google_proof(): void
    {
        [, $state, $http] = $this->startTelegramGoogle('/pets/4');
        session()->invalidate();
        $other = User::factory()->create();
        $this->actingAs($other, 'web')->withSession([
            'google_proof' => 'pending-proof', 'state' => 'another-state', 'google_redirect' => '/settings/account',
        ])->get('/auth/google/callback?state='.rawurlencode($state))
            ->assertRedirect('https://frontend.test/login?telegram_restart=expired&redirect=%2Fpets%2F4')
            ->assertSessionHas('state', 'another-state')->assertSessionHas('google_proof', 'pending-proof')
            ->assertSessionHas('google_redirect', '/settings/account')->assertSessionMissing('google_onboarding');
        $this->assertAuthenticatedAs($other);
        $this->assertNull($other->refresh()->telegram_user_id);
        $this->assertSame(2, $http->count());
    }

    public function test_untrusted_callback_data_cannot_choose_a_restart_destination(): void
    {
        [, $state, $http] = $this->startTelegramGoogle('/invite/private');
        session()->invalidate();
        $this->get('/auth/google/callback?'.http_build_query([
            'state' => 'tg.broken'.substr($state, 10), 'redirect' => '/invite/private', 'telegram_restart' => 'expired',
        ]))->assertRedirect('https://frontend.test/login?error=oauth_failed');
        $this->assertGuest();
        $this->assertSame(0, User::count());
        $this->assertSame(2, $http->count());
    }

    public function test_long_destination_survives_unknown_google_retry_and_confirmation(): void
    {
        $owner = User::factory()->create(['google_id' => 'known']);
        $path = '/requests/3?q='.str_repeat('a', 2000).'&lang=vi#details';
        [$token, $state] = $this->startTelegramGoogle($path);
        $this->get('/auth/google/callback?state='.rawurlencode($state).'&code=unused')
            ->assertRedirect('https://frontend.test/login?error=unknown_google&redirect='.rawurlencode($path).'&onboarding='.$token);
        $this->assertGuest();
        $this->assertSame(1, User::count());

        Socialite::forgetDrivers();
        [, $retryState] = $this->startTelegramGoogle($path, 'known', $token);
        $this->get('/auth/google/callback?state='.rawurlencode($retryState).'&code=unused')
            ->assertRedirect('https://frontend.test/login?onboarding='.$token.'&redirect='.rawurlencode($path));
        $this->assertAuthenticatedAs($owner);
        $this->assertNull($owner->refresh()->telegram_user_id);
        $this->postJson('/api/auth/telegram/onboarding', ['action' => 'status', 'token' => $token])
            ->assertOk()->assertJsonPath('data.step', 'confirm')->assertJsonPath('data.redirect', $path);
        $this->assertSame(1, User::count());
    }

    public function test_unsafe_or_oversized_destinations_are_dropped_without_losing_the_flow(): void
    {
        foreach (['//outside.example', '/'.str_repeat('a', 2048)] as $path) {
            Socialite::forgetDrivers();
            [$token, $state] = $this->startTelegramGoogle($path);
            $this->get('/auth/google/callback?state='.rawurlencode($state).'&code=unused')
                ->assertRedirect('https://frontend.test/login?error=unknown_google&onboarding='.$token);
            $this->get('/auth/google/callback?state='.rawurlencode($state).'&redirect=/forged')
                ->assertRedirect('https://frontend.test/login?telegram_restart=expired');
        }
        $this->assertGuest();
        $this->assertSame(0, User::count());
    }

    /**
     * Exercise real Socialite state handling. Only the two Google HTTP responses are fake.
     *
     * @return array{string, string, MockHandler}
     */
    private function startTelegramGoogle(string $path, string $googleId = 'unlinked', ?string $token = null): array
    {
        $http = new MockHandler([
            new Response(200, [], '{"access_token":"test-access-token"}'),
            new Response(200, [], json_encode(['sub' => $googleId, 'email' => 'new@example.com', 'email_verified' => true], JSON_THROW_ON_ERROR)),
        ]);
        config(['services.google' => [
            'client_id' => 'test', 'client_secret' => 'test', 'redirect' => '/auth/google/callback',
            'guzzle' => ['handler' => $http],
        ]]);
        $token ??= app(TelegramOnboarding::class)->start([
            'telegram_user_id' => 718, 'telegram_chat_id' => '718', 'telegram_username' => 'linh',
            'auth_date_ms' => now()->getTimestampMs(),
        ], $path, 'en', 'existing');
        $response = $this->get('/auth/google/redirect?'.http_build_query(['onboarding' => $token, 'redirect' => '/ignored']))->assertRedirect();
        parse_str(parse_url($response->headers->get('Location'), PHP_URL_QUERY), $query);
        $response->assertSessionHas('state', $query['state'])->assertSessionHas('google_onboarding', $token);
        $this->assertStringNotContainsString($token, $query['state']);

        return [$token, $query['state'], $http];
    }

    private function mockProviderThrowing(\Throwable $exception): void
    {
        $provider = Mockery::mock(Provider::class);
        $provider->shouldReceive('user')->andThrow($exception);

        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);
    }

    private function mockGoogleUser(array $overrides = []): void
    {
        $googleUser = Mockery::mock(SocialiteUser::class);
        $googleUser->shouldReceive('getRaw')->andReturn([
            'email_verified' => $overrides['email_verified'] ?? true,
        ]);
        $googleUser->shouldReceive('getId')->andReturn($overrides['id'] ?? 'google-id');
        $googleUser->shouldReceive('getEmail')->andReturn(
            array_key_exists('email', $overrides) ? $overrides['email'] : 'user@example.com'
        );
        $googleUser->shouldReceive('getName')->andReturn($overrides['name'] ?? 'Google User');
        $googleUser->shouldReceive('getAvatar')->andReturn($overrides['avatar'] ?? 'https://example.com/avatar.png');
        $googleUser->token = $overrides['token'] ?? 'token-123';
        $googleUser->refreshToken = $overrides['refresh_token'] ?? 'refresh-token-123';

        $provider = Mockery::mock(Provider::class);
        $provider->shouldReceive('user')->andReturn($googleUser);

        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);
    }
}
