<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\VerifyEmail;
use App\Services\EmailConfigurationService;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class EmailVerificationFlowTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function verification_in_another_session_confirms_only_the_address(): void
    {
        $current = User::factory()->create();
        $owner = User::factory()->unverified()->create();
        $url = URL::temporarySignedRoute('verification.verify', now()->addHour(), [
            'id' => $owner->id, 'hash' => sha1($owner->email), 'redirect' => '/invite/private-token',
        ]);

        $this->actingAs($current, 'web')->get($url)
            ->assertOk()->assertSee(__('signin.verified_elsewhere'))
            ->assertDontSee($current->email)->assertDontSee($owner->email)
            ->assertDontSee('private-token')->assertHeaderMissing('Location')
            ->assertHeader('Referrer-Policy', 'no-referrer');
        $this->assertTrue($owner->refresh()->hasVerifiedEmail());
        $this->assertAuthenticatedAs($current, 'web');
    }

    #[Test]
    public function signed_out_verification_keeps_the_signed_destination(): void
    {
        $owner = User::factory()->unverified()->create();
        $url = URL::temporarySignedRoute('verification.verify', now()->addHour(), [
            'id' => $owner->id, 'hash' => sha1($owner->email), 'redirect' => '/requests/7?lang=es#details',
        ]);
        $this->get($url)->assertRedirect(rtrim(config('app.frontend_url'), '/').'/requests/7?lang=es&verified=1#details');
        $this->assertAuthenticatedAs($owner, 'web');
        $this->assertTrue($owner->refresh()->hasVerifiedEmail());
    }

    #[Test]
    public function complete_email_verification_flow_works_correctly()
    {
        // Ensure email verification is required for this test run
        app(SettingsService::class)->configureEmailVerificationRequirement(true);
        Notification::fake();

        // Mock email configuration service to simulate working email
        $this->mock(EmailConfigurationService::class, function ($mock) {
            $mock->shouldReceive('isEmailEnabled')->andReturn(true);
        });

        // Step 1: User registers
        $response = $this->postJson('/register', [
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => 'Password1secure',
            'password_confirmation' => 'Password1secure',
        ]);

        $response->assertStatus(201);
        $responseData = $response->json('data');

        // User should be created but not verified
        $this->assertFalse($responseData['email_verified']);
        $this->assertTrue($responseData['email_sent']); // Assuming email config works

        $user = User::where('email', 'test@example.com')->first();
        $this->assertNotNull($user);
        $this->assertNull($user->email_verified_at);

        // Verification email should be sent
        Notification::assertSentTo($user, VerifyEmail::class);

        // Check that verification message was provided
        $this->assertStringContainsString('verification email', $responseData['message']);

        // Step 2: User tries to access verified-only route - should be blocked
        // Cookie-based auth: user is already authenticated via session
        $response = $this->getJson('/api/user');

        $response->assertStatus(403)
            ->assertJson([
                'message' => 'Your email address is not verified.',
            ]);

        // Step 3: User can still access verification routes
        $response = $this->getJson('/api/email/verification-status');

        $response->assertStatus(200)
            ->assertJson([
                'data' => [
                    'verified' => false,
                    'email' => 'test@example.com',
                ],
            ]);

        // Step 4: User verifies email
        $verificationUrl = URL::temporarySignedRoute(
            'verification.verify',
            now()->addMinutes(60),
            [
                'id' => $user->id,
                'hash' => sha1($user->email),
            ]
        );

        // Visit the verification URL; expect redirect to SPA after verification
        $response = $this->get($verificationUrl);
        $response->assertRedirect(rtrim(config('app.frontend_url'), '/').'/?verified=1');

        // Step 5: User can now access protected routes
        $user->refresh(); // Refresh user to get updated email_verified_at

        $this->assertTrue($user->hasVerifiedEmail(), 'User should be verified after verification');

        // Check database directly
        $dbUser = User::find($user->id);
        $this->assertNotNull($dbUser->email_verified_at, 'User should be verified in database');

        // Explicitly authenticate as the user with Sanctum guard for API routes
        $this->actingAs($user, 'sanctum');

        // Now try to access verified-only routes
        $response = $this->getJson('/api/user');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    'id',
                    'name',
                    'email',
                ],
            ]);

        // Test passes - user can access protected routes after verification
    }

    #[Test]
    public function user_can_resend_verification_email_when_unverified()
    {
        Notification::fake();

        // Mock email configuration service to simulate working email
        $this->mock(EmailConfigurationService::class, function ($mock) {
            $mock->shouldReceive('isEmailEnabled')->andReturn(true);
        });

        $user = User::factory()->create([
            'email_verified_at' => null,
        ]);

        // A browser session can resend verification email; PATs are deliberately
        // rejected because verification is credential-lifecycle plumbing.
        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/email/verification-notification');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    'message',
                    'email_sent',
                ],
            ]);

        Notification::assertSentTo($user, VerifyEmail::class);

        $responseData = $response->json('data');
        $this->assertStringContainsString('verification email', $responseData['message']);
    }

    #[Test]
    public function verified_user_cannot_resend_verification_email()
    {
        $user = User::factory()->create([
            'email_verified_at' => now(),
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/email/verification-notification');

        $response->assertStatus(400)
            ->assertJson([
                'message' => 'Email address already verified.',
            ]);
    }
}
