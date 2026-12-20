<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\NotificationType;
use App\Models\NotificationPreference;
use App\Models\User;
use App\Services\SignInMethods;
use App\Services\Telegram\TelegramLoginLinkService;
use App\Services\TelegramMiniAppAuthService;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Mail\Events\MessageSent;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Laravel\Socialite\Contracts\Provider;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as SocialiteUser;
use Mockery;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SignInMethodsTest extends TestCase
{
    /** @var list<string> */
    private array $letters = [];

    protected function setUp(): void
    {
        parent::setUp();
        Event::listen(MessageSent::class, function (MessageSent $event): void {
            $this->letters[] = $event->message->getTextBody();
        });
        config(['telegram.user_bot.username' => 'testbot']);
    }

    private function telegramUser(): User
    {
        return User::factory()->create(['email' => 'telegram_123@telegram.meo-mai-moi.local', 'telegram_user_id' => 123, 'password' => null]);
    }

    private function send(string $email): string
    {
        $before = count($this->letters);
        $this->postJson('/api/sign-in/email', compact('email'))->assertNoContent();
        $this->assertCount($before + 1, $this->letters);
        $this->assertMatchesRegularExpression('/#([a-zA-Z0-9]{64})/', $this->letters[$before]);

        return substr(trim($this->letters[$before]), -64);
    }

    private function complete(string $email, string $token, int $expected = 204): void
    {
        $this->postJson('/api/sign-in/email/complete', compact('email', 'token') + [
            'password' => 'SecurePassword42', 'password_confirmation' => 'SecurePassword42',
        ])->assertStatus($expected);
    }

    private function start(string $provider = 'google', string $action = 'connect'): string
    {
        return $this->postJson('/api/sign-in/request', compact('provider', 'action'))->assertOk()->json('data.url');
    }

    private function confirmation(): string
    {
        return $this->getJson('/api/sign-in/methods')->assertOk()->json('data.request.confirmation');
    }

    private function confirm(string $confirmation, string $action = 'connect', int $status = 204): void
    {
        $this->postJson('/api/sign-in/confirm', compact('action', 'confirmation'))->assertStatus($status);
    }

    public function test_unverified_password_user_can_change_password_and_delete_without_access_to_provider_actions(): void
    {
        $user = User::factory()->unverified()->create();
        $this->actingAs($user, 'web')->getJson('/api/users/me')->assertOk()->assertJsonPath('data.has_password', true);
        $this->getJson('/api/sign-in/methods')->assertForbidden();
        $this->postJson('/api/sign-in/request', ['provider' => 'google', 'action' => 'connect'])->assertForbidden();
        $this->postJson('/api/sign-in/confirm', ['action' => 'delete'])->assertForbidden();
        $this->putJson('/api/users/me/password', [
            'current_password' => 'Password1secure',
            'new_password' => 'NewPassword42', 'new_password_confirmation' => 'NewPassword42',
        ])->assertSuccessful();
        $this->deleteJson('/api/users/me', ['password' => 'NewPassword42'])->assertSuccessful();
        $this->assertModelMissing($user);
    }

    public function test_pending_address_preserves_access_and_only_the_latest_link_can_set_a_password(): void
    {
        $user = $this->telegramUser();
        $this->actingAs($user, 'web')->getJson('/api/sign-in/methods')->assertJsonPath('data.email', null)->assertJsonPath('data.password', false);
        $this->postJson('/api/sign-in/email', ['email' => 'telegram_555@telegram.meo-mai-moi.local'])->assertUnprocessable();
        $old = $this->send('typo@example.org');
        $email = 'correct@example.org';
        $resent = $this->send($email);
        $new = $this->send($email);
        $this->complete('typo@example.org', $old, 422);
        $this->complete($email, $resent, 422);
        $this->getJson('/api/sign-in/methods')->assertJsonPath('data.pending_email', $email);
        $this->assertTrue($user->refresh()->hasVerifiedEmail());
        $this->assertTrue($user->hasTelegramPlaceholderEmail());
        $this->deleteJson('/api/sign-in/email')->assertNoContent();
        $this->complete($email, $new, 422);
        $expired = $this->send($email);
        $this->travel(61)->minutes();
        $this->complete($email, $expired, 422);
        $latest = $this->send($email);
        $other = User::factory()->create();
        $this->app['auth']->forgetGuards();
        $this->actingAs($other, 'web');
        $this->complete($email, $latest, 422);
        $this->actingAs($user, 'web');
        $other->update(['email' => 'Correct@example.org']);
        $this->complete($email, $latest, 422);
        $this->assertTrue($user->refresh()->hasTelegramPlaceholderEmail());
        $this->assertNull($user->password);
        $this->assertSame(123, $user->telegram_user_id);
    }

    public function test_placeholder_is_never_sent_reset_or_verification_mail(): void
    {
        Notification::fake();
        $user = $this->telegramUser();
        $this->postJson('/api/password/email', ['email' => $user->email]);
        $user->sendEmailVerificationNotification();
        Notification::assertNothingSent();
        $this->assertSame([], $this->letters);
    }

    /** @return array<string,array{string}> */
    public static function starts(): array
    {
        return ['Telegram' => ['telegram'], 'Google' => ['google'], 'Email' => ['email']];
    }

    #[DataProvider('starts')]
    public function test_all_three_methods_return_to_the_same_account_and_pets(string $start): void
    {
        $this->seed(PetTypeSeeder::class);
        $user = match ($start) {
            'telegram' => $this->telegramUser(),
            'google' => User::factory()->create(['google_id' => 'g123', 'password' => null]),
            default => User::factory()->create(),
        };
        $this->actingAs($user, 'web');
        $pet = $this->createPetWithOwner($user);
        $type = NotificationType::VACCINATION_REMINDER->value;
        NotificationPreference::updatePreference($user, $type, true, true, false);
        $provider = Mockery::mock(Provider::class);
        $provider->shouldReceive('user')->andReturn((new SocialiteUser)->setRaw(['email_verified' => true])->map(['id' => 'g123', 'email' => 'different@example.org']));
        $provider->shouldReceive('with', 'scopes')->andReturnSelf();
        $provider->shouldReceive('redirect')->andReturn(new RedirectResponse('https://accounts.google.com/'));
        Socialite::shouldReceive('driver')->with('google')->andReturn($provider);
        $this->mock(TelegramMiniAppAuthService::class)->shouldReceive('verify')->andReturn([
            'telegram_user_id' => 123, 'telegram_chat_id' => '123', 'telegram_username' => 'linh', 'auth_date_ms' => now()->getTimestampMs(),
        ]);
        if ($start !== 'google') {
            $session = session()->getId();
            $url = $this->start();
            $this->withCookie(config('session.cookie'), $session);
            $this->get($url)->assertRedirect('https://accounts.google.com/');
            $this->get('/auth/google/callback')->assertOk()->assertSee(__('signin.return'));
            $this->assertNull($user->refresh()->google_id);
            $this->getJson('/api/sign-in/methods')->assertJsonPath('data.request.identity', 'different@example.org');
            $proof = $this->confirmation();
            $this->confirm($proof);
            $this->confirm($proof, 'connect', 422);
            $this->assertSame('different@example.org', $user->refresh()->google_email);
        } else {
            $this->getJson('/api/sign-in/methods')->assertJsonPath('data.google_connected', true)->assertJsonPath('data.google', null);
        }
        if ($start !== 'telegram') {
            $this->postJson('/api/telegram/link-miniapp', ['init_data' => 'signed'])->assertNoContent();
            $this->assertNull($user->refresh()->telegram_user_id);
            $this->getJson('/api/sign-in/methods')->assertJsonPath('data.request.identity', '@linh');
            $this->confirm($this->confirmation());
        }
        $password = 'Password1secure';
        if ($start === 'telegram') {
            $email = 'contact@example.org';
            $token = $this->send($email);
            $this->complete($email, $token);
            $this->complete($email, $token, 422);
            $password = 'SecurePassword42';
        } elseif ($start === 'google') {
            $password = 'SecurePassword42';
            $token = Password::createToken($user);
            $this->withHeader('Origin', 'http://laravel.test')->postJson('/api/password/reset', ['email' => $user->email, 'token' => $token, 'password' => $password, 'password_confirmation' => $password])->assertOk();
        }
        $user->refresh();
        $address = $user->email;
        foreach (['google', 'telegram', 'email'] as $method) {
            $this->app['auth']->forgetGuards();
            $this->app['auth']->shouldUse('web');
            $this->flushSession();
            match ($method) {
                'google' => $this->get('/auth/google/callback')->assertRedirect(),
                'telegram' => $this->postJson('/api/auth/telegram/miniapp', ['init_data' => 'new'])->assertOk(),
                'email' => $this->postJson('/login', ['email' => $address, 'password' => $password])->assertSuccessful(),
            };
            $this->assertAuthenticatedAs($user, 'web');
            $this->assertPetOwnedBy($pet, auth('web')->user());
            $this->assertSame($address, $user->refresh()->email);
            $this->assertFalse(NotificationPreference::isTelegramEnabled($user, $type));
        }
        $this->assertSame(1, User::count());
    }

    public function test_external_proof_cannot_cross_accounts_sessions_or_actions(): void
    {
        $target = $this->telegramUser();
        $other = User::factory()->create(['google_id' => 'taken']);
        $methods = app(SignInMethods::class);
        $session = session()->getId();
        $token = $methods->start($target, $session, 'google', 'connect');
        $this->assertSame('conflict', $methods->prove($token, 'google', ['id' => 'taken', 'label' => $other->email]));
        $token = $methods->start($target, $session, 'google', 'connect');
        $proof = ['id' => 'new', 'label' => 'alternate@example.org'];
        $this->assertNull($methods->prove($token, 'google', $proof));
        $this->assertNull($methods->status($target, 'external')['request']);
        $this->app['auth']->forgetGuards();
        $this->actingAs($target, 'web');
        $confirmation = $this->confirmation();
        $this->confirm($confirmation, 'delete', 422);
        $this->app['auth']->forgetGuards();
        $this->actingAs($other, 'web');
        $this->confirm($confirmation, 'connect', 422);
        $this->app['auth']->forgetGuards();
        $this->actingAs($target, 'web');
        $this->deleteJson('/api/sign-in/request')->assertNoContent();
        $this->confirm($confirmation, 'connect', 422);
        $this->assertSame('invalid_token', $methods->prove($token, 'google', $proof));
        $token = $methods->start($target, $session, 'google', 'connect');
        $methods->prove($token, 'google', $proof);
        $expired = $this->confirmation();
        $this->travel(6)->minutes();
        $this->confirm($expired, 'connect', 422);
        $this->assertNull($target->refresh()->google_id);
        $this->assertSame('taken', $other->refresh()->google_id);
    }

    public function test_removal_and_deletion_require_fresh_remaining_identity(): void
    {
        $user = User::factory()->create(['google_id' => 'abc', 'telegram_user_id' => 123]);
        $this->actingAs($user, 'web');
        $this->postJson('/api/sign-in/confirm', ['action' => 'remove-telegram', 'password' => 'wrong'])->assertUnprocessable();
        $methods = app(SignInMethods::class);
        $email = $user->email;
        foreach (['remove-password', 'remove-telegram', 'remove-google', 'delete'] as $action) {
            $token = $methods->start($user, session()->getId(), 'google', $action);
            $methods->prove($token, 'google', ['id' => 'abc', 'label' => 'abc@example.org']);
            $confirmation = $this->confirmation();
            $this->confirm($confirmation, $action, $action === 'remove-google' ? 422 : 204);
            if ($action === 'delete') {
                break;
            }
            $this->assertSame($email, $user->refresh()->email);
            $this->assertNull($user->password);
            $this->assertSame('abc', $user->google_id);
            if ($action === 'remove-telegram') {
                $this->assertNull($user->telegram_user_id);
            }
        }
        $this->assertDatabaseMissing('users', ['id' => $user->id]);
    }

    public function test_telegram_must_still_belong_to_this_account_when_confirming_google_removal(): void
    {
        $user = User::factory()->create(['telegram_user_id' => 123, 'google_id' => 'g', 'password' => null]);
        $this->actingAs($user, 'web');
        $methods = app(SignInMethods::class);
        $token = $methods->start($user, session()->getId(), 'telegram', 'remove-google');
        $proof = ['telegram_user_id' => 123, 'telegram_username' => 'linh', 'auth_date_ms' => now()->getTimestampMs()];
        $this->assertNull($methods->prove($token, 'telegram', $proof));
        $confirmation = $this->confirmation();
        $user->update(['telegram_user_id' => null]);
        $this->confirm($confirmation, 'remove-google', 422);
        $this->assertSame('g', $user->refresh()->google_id);
    }

    public function test_telegram_can_confirm_deletion_without_a_password(): void
    {
        $user = $this->telegramUser();
        $this->actingAs($user, 'web');
        $methods = app(SignInMethods::class);
        $token = $methods->start($user, session()->getId(), 'telegram', 'delete');
        $proof = ['telegram_user_id' => 123, 'telegram_username' => 'linh', 'auth_date_ms' => now()->getTimestampMs()];
        $this->assertNull($methods->prove($token, 'telegram', $proof));
        $this->confirm($this->confirmation(), 'delete');
        $this->assertDatabaseMissing('users', ['id' => $user->id]);
    }

    public function test_legacy_placeholder_only_owner_keeps_telegram_when_setting_a_password_elsewhere(): void
    {
        $user = $this->telegramUser();
        $user->update(['telegram_user_id' => null]);
        $this->actingAs($user, 'web');
        $token = $this->send('legacy@example.org');
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->complete('legacy@example.org', $token);
        $this->assertGuest('web');
        $this->assertSame(123, $user->refresh()->telegram_user_id);
        $this->assertSame('legacy@example.org', $user->email);
    }

    public function test_passwordless_telegram_session_survives_setup_in_a_signed_out_browser(): void
    {
        $user = $this->telegramUser();
        $this->seed(PetTypeSeeder::class);
        $pet = $this->createPetWithOwner($user);
        $link = app(TelegramLoginLinkService::class)->issueReturnToken($user, '/settings/account');
        $this->get('/auth/telegram/return?token='.$link['token'])->assertRedirect();
        $telegramSession = session()->getId();
        $this->withHeader('Origin', 'http://localhost')->withCredentials()
            ->withCookie(config('session.cookie'), $telegramSession);
        $token = $this->send('external@example.org');

        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->withCookie(config('session.cookie'), '');
        $this->complete('external@example.org', $token);
        $this->assertGuest('web');
        $this->postJson('/login', ['email' => 'external@example.org', 'password' => 'SecurePassword42'])->assertSuccessful();
        $this->assertAuthenticatedAs($user, 'web');
        $this->assertPetOwnedBy($pet, auth('web')->user());

        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->withCookie(config('session.cookie'), $telegramSession)->getJson('/api/sign-in/methods')
            ->assertOk()->assertJsonPath('data.account_id', $user->id)
            ->assertJsonPath('data.email', 'external@example.org')
            ->assertJsonPath('data.password', true)->assertJsonPath('data.telegram', '#123');
        $this->assertPetOwnedBy($pet, auth('web')->user());
    }

    public function test_external_google_callback_cannot_change_the_browser_session_or_bind_on_its_own(): void
    {
        $owner = $this->telegramUser();
        $other = User::factory()->create();
        $methods = app(SignInMethods::class);
        $token = $methods->start($owner, 'miniapp', 'google', 'connect');
        $provider = Mockery::mock(Provider::class);
        $provider->shouldReceive('user')->andReturn((new SocialiteUser)->setRaw(['email_verified' => true])->map(['id' => 'new-google', 'email' => 'new@example.org']));
        Socialite::shouldReceive('driver')->with('google')->andReturn($provider);
        $this->actingAs($other, 'web')->withSession(['google_proof' => $token])->get('/auth/google/callback')->assertOk();
        $this->assertAuthenticatedAs($other, 'web');
        $this->assertNull($owner->refresh()->google_id);
        $this->assertNull($other->refresh()->google_id);
        $this->assertNull($methods->status($owner, session()->getId())['request']);
        $request = $methods->status($owner, 'miniapp')['request'];
        $this->assertSame('new@example.org', $request['identity']);
        $methods->confirm($owner, 'miniapp', 'connect', $request['confirmation']);
        $this->assertSame('new-google', $owner->refresh()->google_id);
        $this->assertSame(2, User::count());
    }
}
